"""Config Flow und Options Flow der Gira Zeitschaltuhr."""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.components.sensor import SensorDeviceClass
from homeassistant.config_entries import ConfigEntry, ConfigFlow, ConfigFlowResult, OptionsFlow
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import selector

from .const import (
    CONF_LUX_ENABLED,
    CONF_LUX_SENSOR,
    CONF_THRESHOLD,
    DEFAULT_THRESHOLD,
    DOMAIN,
    LEGACY_THRESHOLD_ENTITY,
)


def _schema(defaults: dict[str, Any]) -> vol.Schema:
    sensor_key = (
        vol.Optional(CONF_LUX_SENSOR, description={"suggested_value": defaults.get(CONF_LUX_SENSOR)})
    )
    return vol.Schema(
        {
            vol.Required(CONF_LUX_ENABLED, default=defaults.get(CONF_LUX_ENABLED, False)): selector.BooleanSelector(),
            sensor_key: selector.EntitySelector(
                selector.EntitySelectorConfig(domain="sensor", device_class=SensorDeviceClass.ILLUMINANCE)
            ),
            vol.Required(CONF_THRESHOLD, default=defaults.get(CONF_THRESHOLD, DEFAULT_THRESHOLD)): selector.NumberSelector(
                selector.NumberSelectorConfig(
                    min=0, max=2000, step=1, unit_of_measurement="lx", mode=selector.NumberSelectorMode.BOX
                )
            ),
        }
    )


def _validate(user_input: dict[str, Any]) -> dict[str, str]:
    if user_input.get(CONF_LUX_ENABLED) and not user_input.get(CONF_LUX_SENSOR):
        return {CONF_LUX_SENSOR: "sensor_required"}
    return {}


def _clean(user_input: dict[str, Any]) -> dict[str, Any]:
    return {
        CONF_LUX_ENABLED: bool(user_input.get(CONF_LUX_ENABLED)),
        CONF_LUX_SENSOR: user_input.get(CONF_LUX_SENSOR) or None,
        CONF_THRESHOLD: float(user_input.get(CONF_THRESHOLD, DEFAULT_THRESHOLD)),
    }


def _initial_defaults(hass: HomeAssistant) -> dict[str, Any]:
    """Startwerte, Schwelle aus der manuellen Installation übernehmen."""
    defaults: dict[str, Any] = {
        CONF_LUX_ENABLED: False,
        CONF_THRESHOLD: DEFAULT_THRESHOLD,
    }
    if (state := hass.states.get(LEGACY_THRESHOLD_ENTITY)) is not None:
        try:
            defaults[CONF_THRESHOLD] = float(state.state)
        except ValueError:
            pass
    return defaults


class GiraZeitschaltuhrConfigFlow(ConfigFlow, domain=DOMAIN):
    """Einrichtung über die Oberfläche."""

    VERSION = 1

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        errors: dict[str, str] = {}
        if user_input is not None:
            errors = _validate(user_input)
            if not errors:
                return self.async_create_entry(title="Gira Zeitschaltuhr", data={}, options=_clean(user_input))
        defaults = user_input or _initial_defaults(self.hass)
        return self.async_show_form(step_id="user", data_schema=_schema(defaults), errors=errors)

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        return GiraZeitschaltuhrOptionsFlow()


class GiraZeitschaltuhrOptionsFlow(OptionsFlow):
    """Einstellungen → Geräte & Dienste → Gira Zeitschaltuhr → Konfigurieren."""

    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        errors: dict[str, str] = {}
        if user_input is not None:
            errors = _validate(user_input)
            if not errors:
                return self.async_create_entry(data=_clean(user_input))
        defaults = user_input or dict(self.config_entry.options)
        return self.async_show_form(step_id="init", data_schema=_schema(defaults), errors=errors)
