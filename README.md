# homebridge-http-webhooks-matter

Connect HTTP devices to HomeKit through Homebridge. Devices report state through webhooks, and HomeKit controls call the devices’ configured HTTP actions. On Homebridge 2.5.1, a bridge with Matter enabled automatically shares supported accessories from the same webhook configuration.

## Origin and license

The original `homebridge-http-webhooks` plugin was developed by benzman81 and contributors, who retain copyright in their work. This fork begins its own Git history from their version 0.2.0. [Original project](https://github.com/benzman81/homebridge-http-webhooks) · [Upstream source at the fork point](https://github.com/benzman81/homebridge-http-webhooks/tree/45b13fb1af213d960ee3d0f6259d2ff824a53787)

**Modification notice (2026-12-06).** Erfan Reed and contributors added automatic Matter support and renamed the package to `homebridge-http-webhooks-matter`. The entire plugin is distributed under the GNU General Public License version 3 (`GPL-3.0-only`), without warranty. [License](LICENSE) · [Change history](CHANGELOG.md)

## Installation

1. Run `npm pack` in this checkout and copy the resulting archive to the Homebridge host.
2. If replacing `homebridge-http-webhooks` or an earlier local Matter build, back up Homebridge and the directory configured by `cache_directory`. Stop Homebridge for the replacement and run `npm uninstall -g homebridge-http-webhooks` in the npm environment that manages its plugins. The two packages register the same platform and accessory aliases.
3. In that npm environment, install the archive. For version `0.2.1-matter.2`, run `npm install -g ./homebridge-http-webhooks-matter-0.2.1-matter.2.tgz` from the directory containing it.
4. Use the `HttpWebHooks` platform in your Homebridge configuration. When migrating, keep your bridge identity, accessory IDs and names, and cache directory. If your config explicitly names the old package in a plugin list or a qualified identifier such as `homebridge-http-webhooks.HttpWebHooks`, change the package prefix to `homebridge-http-webhooks-matter`. [Example configuration](#configuration)
5. Start Homebridge and check your controls and automations. To roll back, stop Homebridge, remove the fork, reinstall your previous version or local archive, and restore the backups.

If you already have an `HttpWebHooksMatter` entry from an earlier build, leave it in place for the first restart. Homebridge uses it to restore paired endpoints under the primary platform. After that restart you can remove the old entry. Its ID lists are no longer used.

## Accessory behavior on a Matter bridge

Homebridge's `bridge.matter.enabled` setting controls sharing on the main bridge. For a child bridge, enable Matter on that child. Configure accessories in the usual `HttpWebHooks` lists and restart Homebridge. This example automatically creates a temperature endpoint. Send `/?accessoryId=outside&value=-5.25` to update it.

```json
{ "platform": "HttpWebHooks", "sensors": [{ "id": "outside", "name": "Outside", "type": "temperature" }] }
```

Use a unique webhook ID for each accessory. To keep a particular accessory in HomeKit only, set `"matter": false` on its existing configuration entry and restart. A bridge with Matter disabled continues to serve the original HomeKit accessories.

| Existing configuration | Matter behavior |
| --- | --- |
| `lights` | On/off light, or a dimmable light when `brightness_url` is configured. |
| `outlets` | On/off plug-in unit. The independent `stateOutletInUse` flag is available in HomeKit. |
| `switches` | On/off plug-in unit using the configured power actions. |
| `sensors` of type `temperature` or `humidity` | Celsius (−100 to 140) or relative humidity (0–100%). The sensor reports hundredths, including zero, and shows an unknown measurement until the first valid reading. Invalid reports preserve the last reading across restarts. |
| `contact`, `motion`, `occupancy` | `state=true` means contact closed or presence detected. `state=false` opens the contact or clears presence. A configured `autoRelease` updates both protocols when its timer fires. |
| `leak`, `light` | For leaks, `value=1` means wet and `value=0` dry. Send illuminance in lux. Matter encodes readings below 1 lux as 0 and higher readings logarithmically. |
| `airquality`, `smoke` | HomeKit ratings 0–5 (unknown, excellent, good, fair, inferior, poor) map to Matter unknown, good, good, fair, moderate, poor. The smoke endpoint marks itself available after the first detector report. `state=true` signals a smoke alarm and `false` clears it. |
| `co2sensors` | Air quality sensor with a CO₂ concentration in ppm. Overall air quality is unknown. HomeKit uses the configured CO₂ threshold. |
| `statelessswitches` | Each uniquely named, enabled button becomes a Generic Switch. Send `buttonName=Left&event=0` (single), 1 (double) or 2 (long). Repeated presses produce separate events. |
| `pushbuttons` | Momentary plug-in unit. Turning it on calls `push_url` once. It returns to off after one second. |
| `fanv2s` | Fan power and percentage speed use the existing actions and `speed_factor`. Low, medium and high request 33%, 66% and 100%. A fan with power actions alone supports off and high. Automatic mode uses `enableTargetStateControls` and `target_state_url`. |
| `windowcoverings` | Lift uses the existing open, close and intermediate actions. Matter 0 means fully open and 10000 fully closed. Device reports update the current position and direction. `auto_set_current_position` also sets the current position on a successful command. |
| `thermostats` | Temperature, operating mode and the configured temperature target. `thermostatMode` accepts `heat`, `cool` or `heatCool` (default). A mixed-mode thermostat mirrors its single physical target in both occupied setpoints with a zero deadband. |
| `valves` | Open and close use the power actions. `state` reports active/in-use and `statusFault` reports a general fault. Flow rate and timed shutoff require device capabilities beyond the existing webhook. |
| `lockmechanisms` | Lock and unlock use the close and open actions. `lockcurrentstate` 0, 1, 2 and 3 mean unlocked, locked, jammed and unknown. Matter represents jammed as “not fully locked” and unknown as a null state. |
| `garagedooropeners` | Closure with the garage-door tag. Open and close call their corresponding URLs. Reports distinguish open, closed, moving and stopped, and `obstructiondetected=true` sets the blocked-by-sensor error. The current position comes from the opener. There is no stop action in this webhook configuration. |
| `doorbells` | Generic Switch events from the existing `event` webhook provide automation inputs. HomeKit receives its Doorbell and Stateless Programmable Switch events. |
| `security` | HomeKit security panel with stay, away, night, disarm and triggered states. Homebridge 2.5.1 has no equivalent Matter panel type. |

The covering's default `positionConvention` is `legacy`, matching the original 0 → `open_url` action. With `homekit`, 100 means open and 0 means closed in both HomeKit and the device's reports. Intermediate targets use the configured 20/40/60/80 action bands. A missing position action or stop request returns a command error.

Homebridge 2.5.1 forwards fan mode and percentage writes. Swing, rotation direction and physical-control lock use the existing HomeKit controls. A thermostat uses the configured `minTemp`, `maxTemp` and `minStep`. Its reported running mode is available in the mixed-mode Matter cluster. [Homebridge cluster handlers](https://github.com/homebridge/homebridge/blob/v2.5.1/src/matter/clusterHandlerMap.ts)

Dimmers use the existing brightness action and `brightness_factor`. For example, with a factor of 2, a 40% command sends 80 to the device. A webhook with `value=80` reports 40%. The existing brightness key stores the commanded percentage or the device's reported integer, as before. A second key records the percentage for restart. Older ambiguous values at or below 100 are read as percentages until the next report, matching the legacy HomeKit getter.

The local migration test restores the pre-rename Office endpoint and adds a brightness action. The light keeps its Matter endpoint number, UUID, serial number and bridged unique ID when it gains level control. The switch also keeps its endpoint number, UUID and serial number after removing the old companion. The paired-upgrade pilot below covers room and automation retention.

## Local verification

With a Node version supported by Homebridge 2.5.1, run `npm install` and `npm test` in this checkout. Each suite packs the plugin, launches real Homebridge processes with disposable storage, sends loopback HTTP reports and inspects live HAP characteristics and Matter endpoints. The recorder can delay an action or return HTTP 503. The tests cover restart, endpoint removal, feedback during a pending write and operation with Matter disabled.

For the garage, doorbell and panel checks, run `node --test test/closures.test.js`. The test queries the host's device types, invokes the garage's Closure commands and observes the doorbell's Switch events. The 2.5.1 device list includes Closure and Generic Switch. It has no dedicated Doorbell, Chime or security panel. Google lists native Doorbell and Chime separately. Its published list omits Closure and Generic Switch. [Homebridge 2.5.1 device types](https://github.com/homebridge/homebridge/blob/v2.5.1/src/matter/types.ts) · [Google Home device support](https://developers.home.google.com/matter/supported-devices)

### Controller pilots

**Status on 2026-12-06.** The package and protocol checks ran locally. Pairing, room retention, app presentation, notifications and voice control await a physical controller. Use a separate bridge identity, cache and webhook port. Pair the bridge in Google Home using its Matter QR code. Record the hub, firmware and app version with each observation. Repeat on each controller you intend to use.

| Pilot | Procedure and expected observation |
| --- | --- |
| Paired upgrade | On the earlier build, assign a light and switch to rooms and use them in an automation. Upgrade with the same bridge identity, storage, IDs and existing companion entry. After restart, check there is one tile per accessory, operate the dimmer and run the original automation. Remove the old companion and repeat. |
| Measurements | Send `value=0` and then a fractional reading to a temperature or humidity ID. Check both displayed readings. Send a closed/open contact or wet/dry leak transition and check the tile or automation follows it. For CO₂, send 450 and 1200 ppm and check whether the controller displays the numerical concentration. |
| Presence, light and air quality | Set `autoRelease` on a motion or occupancy sensor, send `state=true` and check that the app clears detection after `autoReleaseTime` milliseconds. Send 0 and 500 lux to a light sensor. Send ratings 0, 1 and 5 to an air-quality sensor and record the app's labels. |
| Outlets and push buttons | Turn a test outlet on and off, then send a device-originated `state=true` and check the app updates. Turn a push button on once, count the request to `push_url` and check that the tile returns to idle. |
| Fan, covering and thermostat | Operate the fan speed and a configured intermediate blind position from their tiles. Check the corresponding device requests, then report a different speed and lift position. Change the thermostat target and operating mode. Verify displayed values after restart. |
| Water valve and lock | Use a loopback actuator as the device. Return HTTP 503 for a valve-open command, restore HTTP 200 and retry. Check state after each attempt. Lock, send `lockcurrentstate=2`, then send 3 and record how the app renders an incomplete lock and an unknown state. Google documents restrictions on remote and voice unlock for locks without mandatory PINs. [Google Home door lock support](https://developers.home.google.com/matter/supported-devices#door-locks) |
| Garage | Use a loopback opener. Check whether a garage tile appears and offers open/close. If available, operate both controls. Send `currentdoorstate=2` (opening), 0 (open), 3 (closing), then 4 (stopped) with `obstructiondetected=true`. Check the tile against the bridge state, then report 1 (closed) and clear the obstruction. Record unavailable controls. |
| Doorbell and buttons | Create an automation using a press to turn on a test light. Send `event=0` twice to the doorbell ID, then `event=1`. For a named button include `buttonName`. Check the matching automation history and record native chime, visitor notification and event availability separately on each controller. |
| Smoke | Use the detector fixture to report `state=true` and then `state=false`. Check the alarm tile and record alert, clear and phone notification behavior separately. The local test verifies the smoke condition and its clearance. |

# Retrieve State
To retrieve the current state, you need to call the url `http://yourHomebridgeServerIp:webhook_port/?accessoryId=theAccessoryIdToTrigger`
The returned JSON format is:
```
    {
        "success": true,
        "state": cachedState
    }
```

# Trigger Change for Boolean Accessory
To trigger a change of a boolean accessory you need to call the url `http://yourHomebridgeServerIp:webhook_port/?accessoryId=theAccessoryIdToTrigger&state=NEWSTATE`
Use only the text `true` or `false`. Do not use numbers 1 or 0.

## Contact Sensor
For contact sensors the value for `NEWSTATE` is either `true` for contact or `false` for no contact. If `autoRelease` is used, then the state will be released after `autoReleaseTime`, if not set 5 seconds.

## Motion Sensor
For motion sensors the value for `NEWSTATE` is either `true` for motion detection or `false` for no motion. If `autoRelease` is used, then the state will be released `autoReleaseTime`, if not set 5 seconds.

## Occupancy sensor
For occupancy sensors the value for `NEWSTATE` is either `true` for occupancy detection or `false` for no occupancy. If `autoRelease` is used, than the state will be released `autoReleaseTime`, if not set 5 seconds.

## Smoke Sensor
For smoke sensors the value for `NEWSTATE` is either `true` for smoke detection or `false` for no smoke.

## Switch
For switches the value for `NEWSTATE` is either `true` for on or `false` for off.

## Push Button
For push buttons the value for `NEWSTATE` is `true`. The button will be released automatically.

## Light
For lights the value for `NEWSTATE` is either `true` for on or `false` for off.

## Outlet
For outlets the value for `NEWSTATE` is either `true` for on or `false` for off.

### Outlet In Use
For outlets the additional state `stateOutletInUse` is available. The value for `NEWSTATE` is either `true` for on or `false` for off and
can be changed by calling the url `http://yourHomebridgeServerIp:webhook_port/?accessoryId=theAccessoryIdToTrigger&stateOutletInUse=NEWSTATE`

## Fanv2
For fanv2 the value for `NEWSTATE` is either `true` for on or `false` for off.

## Valve
For valves/faucets the value for `NEWSTATE` is either `true` for on or `false` for off.

### Valve Fault State
For valves the additional state `statusFault` is available. The value for `NEWSTATE` is either `true` for on or `false` for off and
can be changed by calling the url `http://yourHomebridgeServerIp:webhook_port/?accessoryId=theAccessoryIdToTrigger&statusFault=NEWSTATE`

# Trigger Action

## Switch
For switches you can call the url from any system to switch the switch on or off.

## Push Button
For push buttons you can call the url from any system to push the button. The button will be released automatically.

## Doorbell
Doorbells require 2 parameters: accessoryId and the event to trigger:
* Single press = 0
* Double press = 1
* Long press = 2
`http://yourHomebridgeServerIp:webhook_port/?accessoryId=theAccessoryIdToUpdate&event=EVENT`

Examples:
* Ring the doorbell with a single button press: `http://yourHomebridgeServerIp:webhook_port/?accessoryId=theAccessoryIdToUpdate&event=0`
* Ring the doorbell with a long button press: `http://yourHomebridgeServerIp:webhook_port/?accessoryId=theAccessoryIdToUpdate&event=2`

Doorbells are shown as a stateless programmable switch.
When the doorbell is rung by calling the webhooks url, it generates the notification "Roomname doorbell rang." and executes any actions which have been added in the Home app to the stateless programmable switch.
When adding the doorbell to the Home app, it will ask for somme options to recognise familiar faces. These can be ignored, as no camera is associated with the doorbell.

## Light
For lights you can call the url from any system to switch the light on or off.

## Outlet
For outlets you can call the url from any system to switch the outlet on or off.

## Fanv2
For fanv2 you can call the url from any system to switch the fanv2 on or off.

# Update a Numeric Accessory
To update a numeric accessory, you need to call the url `http://yourHomebridgeServerIp:webhook_port/?accessoryId=theAccessoryIdToUpdate&value=NEWVALUE`

## Temperature Sensor
For temperature sensors the value for `NEWVALUE` is the new temperature reading.

## Light Sensor
For light sensors the value for `NEWVALUE` is the new light intensity in lux (as float).

## Humidity Sensor
For humidity sensors the value for `NEWVALUE` is the new relative humidity percentage reading.

## Air Quality Sensor
For air quality sensors the value for `NEWVALUE` is the new air quality value (Between 1-5, 1 Excellent).

## CO2 Sensor
For a CO2 sensor the value for `NEWVALUE` is the new PPM reading.

## Leak Sensor
For leak sensors the value for `NEWVALUE` is the new leak state value (1 for leak, 0 for dry).

## Light (brightness)
For light brightness the value for `NEWVALUE` is the new light brightness (as integer, between 0 and 100 with respect to brightness factor).

# Thermostat
To update a thermostat, you can update four different values:
* Current temperature reading: `http://yourHomebridgeServerIp:webhook_port/?accessoryId=theAccessoryIdToUpdate&currenttemperature=NEWVALUE`
* Target temperature: `http://yourHomebridgeServerIp:webhook_port/?accessoryId=theAccessoryIdToUpdate&targettemperature=NEWVALUE`
* Current state (Off=0 / Heating=1 / Cooling=2): `http://yourHomebridgeServerIp:webhook_port/?accessoryId=theAccessoryIdToUpdate&currentstate=NEWVALUE`
* Target state (Off=0 / Heat=1 / Cool=2 / Auto=3): `http://yourHomebridgeServerIp:webhook_port/?accessoryId=theAccessoryIdToUpdate&targetstate=NEWVALUE`

# Security System
To update the state of security, you can update two different values:
* Current state (Stay=0 / Away=1 / Night=2 / Disarmed=3 / Triggered=4): `http://yourHomebridgeServerIp:webhook_port/?accessoryId=theAccessoryIdToUpdate&currentstate=NEWVALUE`
* Target state (Stay=0 / Away=1 / Night=2 / Disarm=3): `http://yourHomebridgeServerIp:webhook_port/?accessoryId=theAccessoryIdToUpdate&targetstate=NEWVALUE`

# Garage Door Opener
To update a garage door opener, you can update three different values:
* Current door state (Open=0 / Closed=1 / Opening=2 / Closing=3 / Stopped=4): `http://yourHomebridgeServerIp:webhook_port/?accessoryId=theAccessoryIdToUpdate&currentdoorstate=NEWVALUE`
* Target door state (Open=0 / Closed=1): `http://yourHomebridgeServerIp:webhook_port/?accessoryId=theAccessoryIdToUpdate&targetdoorstate=NEWVALUE`
* Obstruction detected (No=0 / Yes=1): `http://yourHomebridgeServerIp:webhook_port/?accessoryId=theAccessoryIdToUpdate&obstructiondetected=NEWVALUE`

# Stateless Switch
Stateless switches requires 3 parameters: accessoryId, buttonName and the event to trigger:
* Single press = 0
* Double press = 1
* Long press = 2

`http://yourHomebridgeServerIp:webhook_port/?accessoryId=theAccessoryIdToUpdate&buttonName=theButtonName&event=EVENT`

# Lock Mechanism
To update a lock mechanism, you can update two different values:

* Current lock state (unsecured=0 / secured=1 / jammed=2 / unknown=3): `http://yourHomebridgeServerIp:webhook_port/?accessoryId=theAccessoryIdToUpdate&lockcurrentstate=NEWVALUE`
* Target lock state (unsecured=0 / secured=1): `http://yourHomebridgeServerIp:webhook_port/?accessoryId=theAccessoryIdToUpdate&locktargetstate=NEWVALUE`

# Window Covering
To update a window covering you can update three different values:
* Current Position (%): `http://yourHomebridgeServerIp:webhook_port/?accessoryId=theAccessoryIdToUpdate&currentposition=%s` (%s is replaced by corresponding current position)
* Target Position (%): `http://yourHomebridgeServerIp:webhook_port/?accessoryId=theAccessoryIdToUpdate&targetposition=%s` (%s is replaced by corresponding target position)
Setting of target position you can realize by send link to: open, 20%, 40%, 60% 80% and close
* Position State (Decreasing=0 / Increasing=1 / Stopped=2): `http://yourHomebridgeServerIp:webhook_port/?accessoryId=theAccessoryIdToUpdate&positionstate=0 (1 or 2)` (position state is not mandatory and not fully tested yet)

If you don't use callbacks to let your covering give feedback of current position back to HomeKit you can set "auto_set_current_position" to true.

# Fanv2
To update a fanv2 you can update five different values:
* Rotation Speed (%): `http://yourHomebridgeServerIp:webhook_port/?accessoryId=theAccessoryIdToUpdate&speed=%s` (%s is replaced by fan's rotation speed)
* Swing Mode (DISABLED=0 / ENABLED=1): `http://yourHomebridgeServerIp:webhook_port/?accessoryId=theAccessoryIdToUpdate&swingMode=0 (or 1)` (To use this feature, "enableSwingModeControls" in config must be set to true.)
* Rotation Direction (CLOCKWISE=0 / COUNTER_CLOCKWISE=1): `http://yourHomebridgeServerIp:webhook_port/?accessoryId=theAccessoryIdToUpdate&rotationDirection=0 (or 1)`
* Lock Physical Controls (DISABLED=0 / ENABLED=1): `http://yourHomebridgeServerIp:webhook_port/?accessoryId=theAccessoryIdToUpdate&lockstate=0 (or 1)` (To use this feature, "enableLockPhysicalControls" in config must be set to true.)
* Target Fan State (MANUAL=0 / AUTO=1): `http://yourHomebridgeServerIp:webhook_port/?accessoryId=theAccessoryIdToUpdate&targetState=0 (or 1)`(To use this feature, "enableTargetStateControls" in config must be set to true.)

# Valve
For valves/faucets you can call the url from any system to switch the valve on or off.

# Configuration
Example config.json:
```
    {
        "platforms": [
            {
                "platform": "HttpWebHooks",
                "webhook_port": "51828",
                "webhook_listen_host": "::", // (optional, default: "0.0.0.0")
                "webhook_enable_cors": true, // (optional, default: false)
                "cache_directory": "./.node-persist/storage", // (optional, default: "./.node-persist/storage")
                "http_auth_user": "test", // (optional, only if you like to secure your api)
                "http_auth_pass": "test", // (optional, only if you like to secure your api)
                "https": true, // (beta state, optional, only if you like to secure your api using ssl certificate)
                "https_keyfile": "/pathToKeyFile/server.key", // (beta state, optional, only if you like to secure your api using ssl certificate)
                "https_certfile": "/pathToKeyFile/server.cert", // (beta state, optional, only if you like to secure your api using ssl certificate)
                "sensors": [
                    {
                        "id": "sensor1",
                        "name": "Contact Sensor name 1",
                        "type": "contact",
                        "autoRelease": false, // (optional)
                        "autoReleaseTime": 7500 // (optional, in ms)
                    },
                    {
                        "id": "sensor2",
                        "name": "Motion Sensor name 2",
                        "type": "motion",
                        "autoRelease": false, // (optional)
                        "autoReleaseTime": 7500 // (optional, in ms)
                    },
                    {
                        "id": "sensor3",
                        "name": "Occupancy Sensor name 3",
                        "type": "occupancy",
                        "autoRelease": false, // (optional)
                        "autoReleaseTime": 7500 // (optional, in ms)
                    },
                    {
                        "id": "sensor4",
                        "name": "Smoke Sensor name 4",
                        "type": "smoke"
                    },
                    {
                        "id": "sensor5",
                        "name": "Temperature Sensor name 5",
                        "type": "temperature"
                    },
                    {
                        "id": "sensor6",
                        "name": "Humidity Sensor name 6",
                        "type": "humidity"
                    },
                    {
                        "id": "sensor7",
                        "name": "Air Quality Sensor name 7",
                        "type": "airquality"
                    },
                    {
                        "id": "sensor8",
                        "name": "Light Sensor name 8",
                        "type": "light"
                    },
                    {
                        "id": "sensor9",
                        "name": "Leak Sensor name 9",
                        "type": "leak"
                    }
                ],
                "switches": [
                    {
                        "id": "switch1",
                        "name": "Switch name 1",
                        "rejectUnauthorized": false, // (optional)
                        "on_url": "your url to call when the switch is turned on", // (optional)
                        "on_method": "GET", // (optional)
                        "on_body": "{ \"on\" : true }", // (optional only for POST, PUT and PATCH; use "on_form" for x-www-form-urlencoded JSON)
                        "on_headers": "{\"Authorization\": \"Bearer ABCDEFGH\", \"Content-Type\": \"application/json\"}", // (optional)
                        "off_url": "your url to call when the switch is turned off", // (optional)
                        "off_method": "GET", // (optional)
                        "off_body": "{ \"on\": false }", // (optional only for POST, PUT and PATCH; use "off_form" for x-www-form-urlencoded JSON)
                        "off_headers": "{\"Authorization\": \"Bearer ABCDEFGH\", \"Content-Type\": \"application/json\"}" // (optional)
                    }
                ],
                "pushbuttons": [
                    {
                        "id": "pushbutton1",
                        "name": "Push Button name 1",
                        "rejectUnauthorized": false, // (optional)
                        "push_url": "your url to call when the pushbutton is pushed", // (optional)
                        "push_method": "GET", // (optional)
                        "push_body": "{ \"push\": true }", // (optional only for POST, PUT and PATCH; use "push_form" for x-www-form-urlencoded JSON)
                        "push_headers": "{\"Authorization\": \"Bearer ABCDEFGH\", \"Content-Type\": \"application/json\"}" // (optional)
                    }
                ],
                "doorbells": [
                    {
                        "id": "doorbell1",
                        "name": "Doorbell name 1",
                        "double_press": false, // (optional, set to true to enable this action if desired)
                        "long_press": false // (optional, set to true to enable this action if desired)
                    }
                ],
                "lights": [
                    {
                        "id": "light1",
                        "name": "Light name 1",
                        "rejectUnauthorized": false, // (optional)
                        "on_url": "your url to call when the light is turned on", // (optional)
                        "on_method": "GET", // (optional)
                        "on_body": "{ \"on\" : true }", // (optional only for POST, PUT and PATCH; use "on_form" for x-www-form-urlencoded JSON)
                        "on_headers": "{\"Authorization\": \"Bearer ABCDEFGH\", \"Content-Type\": \"application/json\"}", // (optional)
                        "off_url": "your url to call when the light is turned off", // (optional)
                        "off_method": "GET", // (optional)
                        "off_body": "{ \"on\": false }", // (optional only for POST, PUT and PATCH; use "off_form" for x-www-form-urlencoded JSON)
                        "off_headers": "{\"Authorization\": \"Bearer ABCDEFGH\", \"Content-Type\": \"application/json\"}", // (optional)
                        "brightness_url": "your url to call when the light brightness is changed", // (optional)
                        "brightness_method": "GET", // (optional)
                        "brightness_body": "{ \"on\" : %statusPlaceholder, \"bri\" : %brightnessPlaceholder}", // (optional only for POST, PUT and PATCH; use "brightness_form" for x-www-form-urlencoded JSON, variables are replaced on the fly)
                        "brightness_headers": "{\"Authorization\": \"Bearer ABCDEFGH\", \"Content-Type\": \"application/json\"}", // (optional)
                        "brightness_factor": 2.55 // (optional to convert homekit brightness to target system brightness)
                    }
                ],
                "thermostats": [
                    {
                        "id": "thermostat1",
                        "name": "Thermostat name 1",
                        "minTemp": 15, // (optional)
                        "maxTemp": 30, // (optional)
                        "minStep": 0.5, // (optional)
                        "rejectUnauthorized": false, // (optional)
                        "set_target_temperature_url": "http://127.0.0.1/thermostatscript.php?targettemperature=%f",        // %f is replaced by the target temperature
                        "set_target_temperature_method": "GET", // (optional)
                        "set_target_temperature_body": "{ \"on\" : true }", // (optional only for POST, PUT and PATCH; use "set_target_temperature_form" for x-www-form-urlencoded JSON)
                        "set_target_temperature_headers": "{\"Authorization\": \"Bearer ABCDEFGH\", \"Content-Type\": \"application/json\"}", // (optional)
                        "set_target_heating_cooling_state_url": "http://127.0.0.1/thermostatscript.php?targetstate=%b",     // %b is replaced by the target state
                        "set_target_heating_cooling_state_method": "GET", // (optional)
                        "set_target_heating_cooling_state_body": "{ \"on\" : true }", // (optional only for POST, PUT and PATCH; use "set_target_heating_cooling_state_form" for x-www-form-urlencoded JSON)
                        "set_target_heating_cooling_state_headers": "{\"Authorization\": \"Bearer ABCDEFGH\", \"Content-Type\": \"application/json\"}" // (optional)
                    }
                ],
                "co2sensors" : [
                    {
                        "id": "co2sensor1",
                        "name": "CO2 Sensor name 1",
                        "co2_peak_level": 1200
                    }
                ],
                "outlets": [
                    {
                        "id": "outlet1",
                        "name": "Outlet name 1",
                        "rejectUnauthorized": false, // (optional)
                        "on_url": "your url to call when the outlet is turned on", // (optional)
                        "on_method": "GET", // (optional)
                        "on_body": "{ \"on\" : true }", // (optional only for POST, PUT and PATCH; use "on_form" for x-www-form-urlencoded JSON)
                        "on_headers": "{\"Authorization\": \"Bearer ABCDEFGH\", \"Content-Type\": \"application/json\"}", // (optional)
                        "off_url": "your url to call when the outlet is turned off", // (optional)
                        "off_method": "GET", // (optional)
                        "off_body": "{ \"on\": false }", // (optional only for POST, PUT and PATCH; use "off_form" for x-www-form-urlencoded JSON)
                        "off_headers": "{\"Authorization\": \"Bearer ABCDEFGH\", \"Content-Type\": \"application/json\"}" // (optional)
                    }
                ],
                "security": [
                    {
                        "id": "security1",
                        "name": "Security System name 1",
                        "rejectUnauthorized": false, // (optional)
                        "set_state_url": "http://localhost/security/mode/%d", // %d is replaced by the target state
                        "set_state_method": "GET", // (optional)
                        "set_state_body": "{ \"on\": true }", // (optional only for POST, PUT and PATCH; use "set_state_form" for x-www-form-urlencoded JSON)
                        "set_state_headers": "{\"Authorization\": \"Bearer ABCDEFGH\", \"Content-Type\": \"application/json\"}" // (optional)
                    }
                ],
                "garagedooropeners": [
                    {
                        "id": "garagedooropener1",
                        "name": "Garage Door Opener name 1",
                        "rejectUnauthorized": false, // (optional)
                        "open_url" : "your url to call when the garage door is opened", // (optional)
                        "open_method" : "GET", // (optional)
                        "open_body": "{ \"open\": true }", // (optional only for POST, PUT and PATCH; use "open_form" for x-www-form-urlencoded JSON)
                        "open_headers": "{\"Authorization\": \"Bearer ABCDEFGH\", \"Content-Type\": \"application/json\"}", // (optional)
                        "close_url" : "your url to call when the garage door is closed", // (optional)
                        "close_method" : "GET", // (optional)
                        "close_body": "{ \"open\": false }", // (optional only for POST, PUT and PATCH; use "close_form" for x-www-form-urlencoded JSON)
                        "close_headers": "{\"Authorization\": \"Bearer ABCDEFGH\", \"Content-Type\": \"application/json\"}" // (optional)
                    }
                ],
                "statelessswitches": [
                    {
                    "id": "statelessswitch1",
                    "name": "Stateless Switch name 1",
                    "buttons": [//the buttons of the switch
                    "name": "Stateless Switch 1",
                    "buttons": [ //the buttons of the switch
                        {
                            "name": "Button1" // (The name does not appear in Home app but appear in Eve app)
                            "double_press": false, // (optional, set to true to enable this action if desired)
                            "long_press": false // (optional, set to true to enable this action if desired)
                        },
                        {
                            "name": "Button2", // (The name does not appear in Home app but appear in Eve app)
                            "double_press": false, // (optional, set to true to enable this action if desired)
                            "long_press": false // (optional, set to true to enable this action if desired)
                        }
                    ]
                    }
                ],
                "windowcoverings": [
                    {
                        "id": "windowcovering1",
                        "name": "Window Covering name 1",
                        "rejectUnauthorized": false, // (optional)
                        "open_url" : "http://your.url/to/open",
                        "open_method" : "GET", // (optional)
                        "open_body": "{ \"open\": true }", // (optional only for POST, PUT and PATCH; use "open_form" for x-www-form-urlencoded JSON)
                        "open_headers": "{\"Authorization\": \"Bearer ABCDEFGH\", \"Content-Type\": \"application/json\"}", // (optional)
                        "open_80_url" : "http://your.url/to/open80%",
                        "open_80_method" : "GET", // (optional)
                        "open_80_body": "{ \"open\": true }", // (optional only for POST, PUT and PATCH; use "open_80_form" for x-www-form-urlencoded JSON)
                        "open_80_headers": "{\"Authorization\": \"Bearer ABCDEFGH\", \"Content-Type\": \"application/json\"}", // (optional)
                        "open_60_url" : "http://your.url/to/open60%",
                        "open_60_method" : "GET", // (optional)
                        "open_60_body": "{ \"open\": true }", // (optional only for POST, PUT and PATCH; use "open_60_form" for x-www-form-urlencoded JSON)
                        "open_60_headers": "{\"Authorization\": \"Bearer ABCDEFGH\", \"Content-Type\": \"application/json\"}", // (optional)
                        "open_40_url" : "http://your.url/to/open40%",
                        "open_40_method" : "GET", // (optional)
                        "open_40_body": "{ \"open\": true }", // (optional only for POST, PUT and PATCH; use "open_40_form" for x-www-form-urlencoded JSON)
                        "open_40_headers": "{\"Authorization\": \"Bearer ABCDEFGH\", \"Content-Type\": \"application/json\"}", // (optional)
                        "open_20_url" : "http://your.url/to/open20%",
                        "open_20_method" : "GET", // (optional)
                        "open_20_body": "{ \"open\": true }", // (optional only for POST, PUT and PATCH; use "open_20_form" for x-www-form-urlencoded JSON)
                        "open_20_headers": "{\"Authorization\": \"Bearer ABCDEFGH\", \"Content-Type\": \"application/json\"}", // (optional)
                        "close_url" : "http://your.url/to/close",
                        "close_method" : "GET", // (optional)
                        "close_body": "{ \"open\": false }", // (optional only for POST, PUT and PATCH; use "close_form" for x-www-form-urlencoded JSON)
                        "close_headers": "{\"Authorization\": \"Bearer ABCDEFGH\", \"Content-Type\": \"application/json\"}", // (optional)
                        "auto_set_current_position": true // (optional, default: false)
                     }
                ],
                "lockmechanisms": [
                    {
                        "id": "lockmechanism1",
                        "name": "Lock Mechanism name 1",
                        "rejectUnauthorized": false, // (optional)
                        "open_url" : "your url to unlock the lock mechanism", // (optional)
                        "open_method" : "GET",// (optional)
                        "open_body": "{ \"open\": true }", // (optional only for POST, PUT and PATCH; use "open_form" for x-www-form-urlencoded JSON)
                        "open_headers": "{\"Authorization\": \"Bearer ABCDEFGH\", \"Content-Type\": \"application/json\"}", // (optional)
                        "close_url" : "your url to lock the lock mechanism", // (optional)
                        "close_method" : "GET", // (optional)
                        "close_body": "{ \"open\": false }", // (optional only for POST, PUT and PATCH; use "close_form" for x-www-form-urlencoded JSON)
                        "close_headers": "{\"Authorization\": \"Bearer ABCDEFGH\", \"Content-Type\": \"application/json\"}" // (optional)
                    }
                ],
                "fanv2s": [
                    {
                        "id": "fanv21",
                        "name": "Fanv2 name 1",
                        "rejectUnauthorized": true, // (optional)
                        "on_url": "your url to call when the fanv2 is turned on",
                        "on_method": "GET",
                        "on_body": "{ \"on\" : true }",
                        "on_headers": "{\"Authorization\": \"Bearer ABCDEFGH\", \"Content-Type\": \"application/json\"}",
                        "off_url": "your url to call when the fanv2 is turned off",
                        "off_method": "GET",
                        "off_body": "{ \"off\" : true }",
                        "off_headers": "{\"Authorization\": \"Bearer ABCDEFGH\", \"Content-Type\": \"application/json\"}",
                        "speed_url": "your url to call when the fanv2 speed is changed",
                        "speed_method": "GET",
                        "speed_body": "{ \"on\" : %statusPlaceholder, \"speed\" : %speedPlaceholder}",
                        "speed_headers": "{\"Authorization\": \"Bearer ABCDEFGH\", \"Content-Type\": \"application/json\"}",
                        "speed_factor":2.55,
                        "enableLockPhysicalControls": true,
                        "lock_url": "your url to call when the fanv2's physical controls are locked",
                        "lock_method": "GET",
                        "lock_body": "{ \"physicalLock\": true }",
                        "lock_headers": "{\"Authorization\": \"Bearer ABCDEFGH\", \"Content-Type\": \"application/json\"}",
                        "unlock_url": "your url to call when the fanv2's physical controls are unlocked",
                        "unlock_method": "GET",
                        "unlock_body": "{ \"physicalLock\": false }",
                        "unlock_headers": "{\"Authorization\": \"Bearer ABCDEFGH\", \"Content-Type\": \"application/json\"}",
                        "enableTargetStateControls": true,
                        "target_state_url": "your url to call when the fanv2's target state is changed",
                        "target_state_method": "GET",
                        "target_state_body": "{ \"mode\": %targetState }",
                        "target_state_headers": "{\"Authorization\": \"Bearer ABCDEFGH\", \"Content-Type\": \"application/json\"}",
                        "enableSwingModeControls": true,
                        "swing_mode_url": "your url to call when the fanv2's swing mode is changed",
                        "swing_mode_method": "GET",
                        "swing_mode_body": "{ \"swing_mode\": %swingMode }",
                        "swing_mode_headers": "{\"Authorization\": \"Bearer ABCDEFGH\", \"Content-Type\": \"application/json\"}",
                        "rotation_direction_url": "your url to call when the fanv2's rotation direction is changed",
                        "rotation_direction_method": "GET",
                        "rotation_direction_body": "{ \"rotation_direction\": %rotationDirection }",
                        "rotation_direction_headers": "{\"Authorization\": \"Bearer ABCDEFGH\", \"Content-Type\": \"application/json\"}"
                    }
                ],
                "valves": [
                    {
                        "id": "valve1",
                        "name": "Valve name 1",
                        "type": "generic valve", // (optional)
                        "rejectUnauthorized": false, // (optional)
                        "on_url": "your url to call when the valve is turned on", // (optional)
                        "on_method": "GET", // (optional)
                        "on_body": "{ \"on\" : true }", // (optional only for POST, PUT and PATCH; use "on_form" for x-www-form-urlencoded JSON)
                        "on_headers": "{\"Authorization\": \"Bearer ABCDEFGH\", \"Content-Type\": \"application/json\"}", // (optional)
                        "off_url": "your url to call when the valve is turned off", // (optional)
                        "off_method": "GET", // (optional)
                        "off_body": "{ \"on\": false }", // (optional only for POST, PUT and PATCH; use "off_form" for x-www-form-urlencoded JSON)
                        "off_headers": "{\"Authorization\": \"Bearer ABCDEFGH\", \"Content-Type\": \"application/json\"}" // (optional)
                    }
                ]
            }
        ]
    }
```

## Cache Directory Storage (cache_directory)
Homebridge needs write access to the directory where the plugin stores accessory state. For a new installation, choose an empty directory. When upgrading, use the existing directory to preserve saved state.

## HTTPS
If you want to create a secure connection for the webhooks you need to enable it by setting *https* to true. Then a self signed
ssl certificate will be created automatically and a secure connection will be used. If you want to use your own generated ssl certificate you can do this by setting the values for *https_keyfile* and *https_certfile* to the corresponding file paths.
