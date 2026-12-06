# Accessory roadmap

These are proposed additions to the HomeKit accessories exposed by `homebridge-http-webhooks-matter`. For devices you can configure today, see the [accessory guides](www/accessories.html).

## Next accessories

- **HDMI input selector.** Choose a named input in Apple Home, send its HTTP action to a media hub and show the active input when the hub reports it.
- **Humidifier and dehumidifier.** Set a humidity target and see the measured humidity and operating state. The appliance would continue to manage its own water cutoff.

## Extensions to existing accessories

| Accessory | Proposed capability |
| --- | --- |
| Environmental sensors | Carbon monoxide alarm and concentration, battery status, and PM2.5, PM10 or VOC readings where available |
| Lights | Color and adjustable white temperature |
| Window coverings | Horizontal or vertical slat tilt alongside lift position |
| Valves | Set duration, remaining time and independent flow feedback |

## Other device families under consideration

Air purifiers, heaters and air conditioners, multi-zone irrigation, motorized windows, doors and vents could use the same HTTP action and feedback model. Media controls could extend to receivers, speakers and set-top boxes. Multi-outlet faucets and showers would need individually addressable valves. HomeKit routers would require a separate integration with hardware that can apply network policy.
