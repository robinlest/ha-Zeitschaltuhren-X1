"""Gira Zeitschaltuhr: Karte, Dämmerungssensor und Zufallsschaltung."""

from __future__ import annotations

import logging
from pathlib import Path
import random
from typing import Any

import voluptuous as vol

from homeassistant.components import frontend, websocket_api
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry, ConfigEntryState
from homeassistant.const import ATTR_ENTITY_ID, Platform
from homeassistant.core import (
    HassJob,
    HomeAssistant,
    ServiceCall,
    callback,
    split_entity_id,
)
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import config_validation as cv, entity_registry as er
from homeassistant.helpers.event import async_call_later
from homeassistant.helpers.typing import ConfigType

from .const import (
    ATTR_ACTION,
    ATTR_DATA,
    ATTR_OFFSET,
    ATTR_TARGET,
    ATTR_WINDOW,
    CARD_FILE,
    CONF_LUX_ENABLED,
    CONF_LUX_SENSOR,
    CONF_THRESHOLD,
    DEFAULT_THRESHOLD,
    DEFAULT_WINDOW,
    DOMAIN,
    SERVICE_RANDOM,
    URL_BASE,
    VERSION,
    WS_CONFIG,
)

_LOGGER = logging.getLogger(__name__)

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)
PLATFORMS: list[Platform] = [Platform.BINARY_SENSOR]

CARD_PATH = Path(__file__).parent / "www"

RANDOM_SCHEMA = vol.Schema(
    {
        vol.Required(ATTR_TARGET): cv.entity_ids,
        vol.Required(ATTR_ACTION): cv.service,
        vol.Optional(ATTR_DATA, default=dict): vol.Any(dict, None),
        vol.Optional(ATTR_WINDOW, default=DEFAULT_WINDOW): vol.All(
            vol.Coerce(int), vol.Range(min=0, max=120)
        ),
        vol.Optional(ATTR_OFFSET): vol.Coerce(int),  # nur Info für die Karte
    }
)


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Karte bereitstellen, WebSocket-Befehl und Dienst registrieren."""
    await hass.http.async_register_static_paths(
        [StaticPathConfig(URL_BASE, str(CARD_PATH), False)]
    )
    # Version + Änderungszeit als Cache-Buster: der Browser lädt jede neue Karte
    mtime = await hass.async_add_executor_job(
        lambda: int((CARD_PATH / CARD_FILE).stat().st_mtime)
    )
    frontend.add_extra_js_url(hass, f"{URL_BASE}/{CARD_FILE}?v={VERSION}-{mtime}")
    websocket_api.async_register_command(hass, ws_config)
    _register_random_service(hass)
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Config Entry einrichten."""
    if entry.options.get(CONF_LUX_ENABLED):
        await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    else:
        _remove_lux_entities(hass, entry)
    entry.async_on_unload(entry.add_update_listener(_async_options_updated))
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Config Entry entladen."""
    if entry.options.get(CONF_LUX_ENABLED):
        return await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    return True


async def _async_options_updated(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Optionen wirken ohne Neustart."""
    await hass.config_entries.async_reload(entry.entry_id)


@callback
def _remove_lux_entities(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Helligkeit aus: Dämmerungssensor entfernen, damit nichts verwaist."""
    registry = er.async_get(hass)
    for ent in er.async_entries_for_config_entry(registry, entry.entry_id):
        registry.async_remove(ent.entity_id)


@callback
def dusk_entity_id(hass: HomeAssistant, entry: ConfigEntry) -> str | None:
    """Entity-ID des Dämmerungssensors dieser Integration."""
    return er.async_get(hass).async_get_entity_id(
        Platform.BINARY_SENSOR, DOMAIN, f"{entry.entry_id}_dusk"
    )


@websocket_api.websocket_command({vol.Required("type"): WS_CONFIG})
@callback
def ws_config(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Einstellungen für die Karte."""
    result: dict[str, Any] = {
        "version": VERSION,
        "configured": False,
        "lux_enabled": False,
        "dusk_entity": None,
        "lux_sensor": None,
        "threshold": None,
        "random_service": f"{DOMAIN}.{SERVICE_RANDOM}",
    }
    entries = [
        e
        for e in hass.config_entries.async_entries(DOMAIN)
        if e.state is ConfigEntryState.LOADED
    ]
    if entries:
        entry = entries[0]
        opts = entry.options
        result["configured"] = True
        if opts.get(CONF_LUX_ENABLED):
            result["lux_enabled"] = True
            result["dusk_entity"] = dusk_entity_id(hass, entry)
            result["lux_sensor"] = opts.get(CONF_LUX_SENSOR)
            result["threshold"] = float(opts.get(CONF_THRESHOLD, DEFAULT_THRESHOLD))
    connection.send_result(msg["id"], result)


@callback
def _register_random_service(hass: HomeAssistant) -> None:
    """Dienst gira_zeitschaltuhr.zufall: Aktion mit zufälliger Verzögerung."""

    async def _handle(call: ServiceCall) -> None:
        targets: list[str] = call.data[ATTR_TARGET]
        action: str = call.data[ATTR_ACTION]
        data: dict[str, Any] = dict(call.data.get(ATTR_DATA) or {})
        window: int = call.data[ATTR_WINDOW]
        domain, service = split_entity_id(action)
        if not hass.services.has_service(domain, service):
            raise HomeAssistantError(f"Aktion {action} existiert nicht")
        delay = random.randint(0, window * 60)
        _LOGGER.debug("Zufall: %s für %s in %s s", action, targets, delay)

        async def _run(_now: Any) -> None:
            try:
                await hass.services.async_call(
                    domain,
                    service,
                    {**data, ATTR_ENTITY_ID: targets},
                    blocking=True,
                    context=call.context,
                )
            except Exception:  # noqa: BLE001 - Zeitplan soll weiterlaufen
                _LOGGER.exception("Zufall: %s für %s fehlgeschlagen", action, targets)

        async_call_later(hass, delay, HassJob(_run, cancel_on_shutdown=True))

    hass.services.async_register(DOMAIN, SERVICE_RANDOM, _handle, RANDOM_SCHEMA)
