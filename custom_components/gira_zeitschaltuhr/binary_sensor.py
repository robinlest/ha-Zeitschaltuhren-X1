"""Dämmerungssensor: an = dunkel (Helligkeit unter der Schwelle)."""

from __future__ import annotations

from typing import Any

from homeassistant.components.binary_sensor import BinarySensorEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import STATE_ON, STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import CALLBACK_TYPE, Event, EventStateChangedData, HomeAssistant, callback
from homeassistant.helpers import entity_registry as er, issue_registry as ir
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.event import async_call_later, async_track_state_change_event
from homeassistant.helpers.restore_state import RestoreEntity

from .const import (
    CONF_LUX_SENSOR,
    CONF_THRESHOLD,
    DEFAULT_THRESHOLD,
    DOMAIN,
    DUSK_DELAY_SECONDS,
    HYSTERESIS,
    SUGGESTED_DUSK_ENTITY,
)

ISSUE_CONFLICT = "dusk_entity_conflict"


async def async_setup_entry(
    hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    """Dämmerungssensor anlegen."""
    _check_conflict(hass, entry)
    async_add_entities([DuskSensor(entry)])


@callback
def _check_conflict(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Hinweis, wenn binary_sensor.dammerung schon von etwas anderem belegt ist."""
    registry = er.async_get(hass)
    other = registry.async_get(SUGGESTED_DUSK_ENTITY)
    if other and other.unique_id != f"{entry.entry_id}_dusk":
        ir.async_create_issue(
            hass,
            DOMAIN,
            ISSUE_CONFLICT,
            is_fixable=False,
            severity=ir.IssueSeverity.WARNING,
            translation_key=ISSUE_CONFLICT,
            translation_placeholders={"entity_id": SUGGESTED_DUSK_ENTITY},
        )
    else:
        ir.async_delete_issue(hass, DOMAIN, ISSUE_CONFLICT)


def _lux(state: Any) -> float | None:
    if state is None or state.state in (STATE_UNKNOWN, STATE_UNAVAILABLE):
        return None
    try:
        return float(state.state)
    except (TypeError, ValueError):
        return None


class DuskSensor(RestoreEntity, BinarySensorEntity):
    """Wird nach 2 min unter der Schwelle an, nach 2 min über Schwelle + 10 % aus.

    Ist der Helligkeitssensor nicht verfügbar, bleibt der letzte Zustand.
    """

    _attr_has_entity_name = True
    _attr_translation_key = "dusk"
    _attr_should_poll = False

    def __init__(self, entry: ConfigEntry) -> None:
        self._source: str = entry.options[CONF_LUX_SENSOR]
        self._threshold = float(entry.options.get(CONF_THRESHOLD, DEFAULT_THRESHOLD))
        self._attr_unique_id = f"{entry.entry_id}_dusk"
        # Vorschlag für die Entity-ID; gilt nur bei der ersten Registrierung
        self.entity_id = SUGGESTED_DUSK_ENTITY
        self._attr_is_on: bool | None = None
        self._pending: bool | None = None
        self._cancel_pending: CALLBACK_TYPE | None = None

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        return {"schwelle": self._threshold, "quelle": self._source}

    async def async_added_to_hass(self) -> None:
        await super().async_added_to_hass()
        if (last := await self.async_get_last_state()) is not None and last.state in (
            "on",
            "off",
        ):
            self._attr_is_on = last.state == STATE_ON
        if self._attr_is_on is None:
            lux = _lux(self.hass.states.get(self._source))
            if lux is not None:
                self._attr_is_on = lux < self._threshold
        self.async_on_remove(
            async_track_state_change_event(self.hass, [self._source], self._source_changed)
        )
        self.async_on_remove(self._cancel)
        self._evaluate()

    @callback
    def _source_changed(self, event: Event[EventStateChangedData]) -> None:
        self._evaluate()

    @callback
    def _cancel(self) -> None:
        if self._cancel_pending:
            self._cancel_pending()
        self._cancel_pending = None
        self._pending = None

    @callback
    def _evaluate(self) -> None:
        lux = _lux(self.hass.states.get(self._source))
        if lux is None:
            target = self._attr_is_on  # letzter Zustand bleibt
        elif self._attr_is_on:
            target = lux < self._threshold * (1 + HYSTERESIS)
        else:
            target = lux < self._threshold

        if target is None or target == self._attr_is_on:
            self._cancel()
            self.async_write_ha_state()
            return
        if self._attr_is_on is None:
            # noch kein Zustand bekannt: sofort setzen
            self._attr_is_on = target
            self.async_write_ha_state()
            return
        if self._pending == target:
            return
        self._cancel()
        self._pending = target
        self._cancel_pending = async_call_later(self.hass, DUSK_DELAY_SECONDS, self._apply)

    @callback
    def _apply(self, _now: Any) -> None:
        self._cancel_pending = None
        if self._pending is not None:
            self._attr_is_on = self._pending
            self._pending = None
            self.async_write_ha_state()
