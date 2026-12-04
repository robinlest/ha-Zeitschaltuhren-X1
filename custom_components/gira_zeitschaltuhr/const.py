"""Konstanten der Gira-Zeitschaltuhr-Integration."""

from __future__ import annotations

from typing import Final

DOMAIN: Final = "gira_zeitschaltuhr"
VERSION: Final = "2.2.0b1"

CONF_LUX_ENABLED: Final = "lux_enabled"
CONF_LUX_SENSOR: Final = "lux_sensor"
CONF_THRESHOLD: Final = "threshold"

DEFAULT_THRESHOLD: Final = 30.0
HYSTERESIS: Final = 0.10  # 10 % über der Schwelle, bis es wieder "hell" ist
DUSK_DELAY_SECONDS: Final = 120  # Ein- und Ausschaltverzögerung

# Alte Helfer der manuellen Installation (nur zur Übernahme der Schwelle)
LEGACY_THRESHOLD_ENTITY: Final = "input_number.dammerungsschwelle"
SUGGESTED_DUSK_ENTITY: Final = "binary_sensor.dammerung"

# Karte
URL_BASE: Final = "/gira_zeitschaltuhr"
CARD_FILE: Final = "gira-zeitschaltuhr-card.js"

# Zufallsschaltung
SERVICE_RANDOM: Final = "zufall"
ATTR_TARGET: Final = "ziel"
ATTR_ACTION: Final = "aktion"
ATTR_DATA: Final = "daten"
ATTR_WINDOW: Final = "fenster"
ATTR_OFFSET: Final = "versatz"
DEFAULT_WINDOW: Final = 30

WS_CONFIG: Final = f"{DOMAIN}/config"
