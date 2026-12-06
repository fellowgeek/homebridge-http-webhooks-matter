# HTTP webhook accessory roadmap

Start with a four-input HDMI selector and a humidifier. Both have existing DIY hardware to exercise the full path from Apple Home to a device and back. Follow with sensor telemetry and optional features for existing accessories. Each milestone should be small enough to use locally and submit upstream on its own.

**Scope.** This plan covers HomeKit services exposed through Homebridge, using the plugin’s existing inbound webhooks and outbound HTTP actions. Cameras and doorbells are outside the expansion scope. All new configuration names and request examples below are proposals.

**Starting point.** Before this document was added, the local project files matched upstream version 0.2.0 at commit `45b13fb1af213d960ee3d0f6259d2ff824a53787`. Useful existing models include the thermostat for current and target values, the stateless switch for multiple named controls, and the valve for existing sprinkler configurations. [Upstream snapshot](https://github.com/benzman81/homebridge-http-webhooks/tree/45b13fb1af213d960ee3d0f6259d2ff824a53787) · [HomeKit service definitions](https://github.com/homebridge/HAP-NodeJS/blob/latest/src/lib/definitions/ServiceDefinitions.ts)

## 1. HDMI input selector

Expose a HomeKit `Television` service with four linked `InputSource` services. Give each input a stable integer identifier, a user-facing name, and its own HTTP action. This lets users name their sources and lets firmware keep its existing HDMI1 through HDMI4 commands. Give the TV a stable accessory identity derived from the configured ID.

- Publish the TV as an external accessory and pair it individually in Home. The current platform returns a list of bridged accessories and gives the same list to the webhook server. Include the external TV in webhook routing while advertising it only once. [Homebridge external accessory API](https://developers.homebridge.io/homebridge/interfaces/API.html#publishexternalaccessories)
- Map a selection in Home to one HTTP action. Accept an inbound report such as `/?accessoryId=media-selector&activeInput=2` when the device or hub knows the active input. For one-way IR, offer an explicit last-commanded mode and explain that using another remote can leave Home out of sync.
- Configure power separately. The pilot switch sends the same IR toggle for on and off. Use discrete commands or reliable power feedback before enabling a toggle-backed power action. Define and test the HomeKit active state for an always-powered selector as a separate configuration.
- **Acceptance.** Pair the selector, choose each input by name, confirm one matching command per selection, and report an input change from the hub. Rename or reorder inputs and restart Homebridge. Pairing, input identifiers, and routing should survive. A failed HTTP action must surface an error and preserve the previous input.

## 2. Humidifier and dehumidifier

Add the `HumidifierDehumidifier` service, starting with a humidifier-only configuration. Expose enabled state, measured relative humidity, current operating state, and a writable humidity target. Add the dehumidifier mode and its own target threshold when there is a fixture to verify it. [Homebridge humidifier service](https://developers.homebridge.io/hap-nodejs/classes/_definitions.Services.HumidifierDehumidifier.html)

- The pilot combines a room humidity sensor with a relay and a binary low-water signal. Have the hub or firmware apply the target with hysteresis and retain the device’s local low-water cutoff. The plugin translates Home settings and device reports. A binary float or Hall switch can signal low water but provides no measured fill percentage.
- Home changing the target should call the configured target URL once. A humidity reading updates the measurement. A relay or cutoff report updates the operating state. For example, a device enabled at a 45% target can be idle when the room is at 48%.
- **Acceptance.** Set the target in Home, exercise both sides of the control band, trip the local cutoff, and refill. Confirm that Home shows the reported operating state throughout and that restart restores the target without energizing the relay.

## 3. Sensor telemetry and existing accessories

Ship each row independently. Optional characteristics should appear only when configured and backed by a device or hub signal.

| Addition | Implementation and acceptance check |
| --- | --- |
| Carbon monoxide | Add a dedicated `CarbonMonoxideSensor` with a detector-reported alarm flag and optional concentration in ppm. Exercise alarm, clear, and a zero reading. Keep the existing CO₂ configuration and cache keys intact. A DIY MQ-7 estimate can supply supplementary telemetry. Use a suitable detector as the alarm source. |
| Battery status | Attach a battery service to the sensor it powers. Accept level, low-battery state, and charging state where available. Test zero, a low-to-normal transition, and a sensor without battery configuration. |
| Detailed air quality | Extend the existing air-quality sensor with optional PM2.5, PM10, and VOC density. Document HomeKit units and any conversion required at the device. Verify that a PM-only update preserves the overall rating and other readings. |
| Color and tunable-white lights | Extend the current dimmable light with hue/saturation or white color temperature according to hardware capability. Document degrees, percent, and mireds. Exercise a color change, a device-originated update, and a legacy brightness-only light. |
| Blind tilt | Add current and target horizontal or vertical tilt angles to the existing window covering. Verify that changing tilt preserves lift position and that lift-only configurations still behave as before. |
| Timed valves and flow feedback | Add set duration, remaining duration, and optional independent in-use feedback. Let the controller enforce shutoff. Exercise “requested on, no flow,” confirmed flow, early stop, and restart during a timed run. Preserve the existing active/in-use behavior for old configurations. |

## 4. Additional device families

| Device | First usable increment | Acceptance check |
| --- | --- | --- |
| Air purifier | `AirPurifier` with enabled state, current activity and manual/auto mode. Add speed and linked filter maintenance when the device reports them. | A filter change or idle report updates Home without sending a motor command. |
| Heater or air conditioner | `HeaterCooler` with measured temperature, supported modes, and the heating or cooling thresholds the unit implements. | A cooling-only device offers its supported controls and distinguishes an idle compressor from active cooling. |
| Multi-zone irrigation | `IrrigationSystem` with linked valve services, stable zone identities, and device-reported activity and duration. Build on the timed-valve work. | Run and stop one named zone, restart mid-run, and reconcile remaining time with the controller. Other zones retain their state. |
| Motorized window or door | `Window` or `Door` with target position, reported position, and direction of travel. Expose obstruction feedback when supplied. | Request a partial opening, stop partway, and verify the actual position in Home. |
| Motorized vent slats | Use `Slats` on a supported appliance and map orientation, current state, and supported tilt controls. | Verify service visibility in the intended HomeKit app and angle feedback on a real vent before offering it as a supported configuration. |

### Other HomeKit accessories beyond the pilot hardware

| Accessory | What the plugin could expose | Scope decision |
| --- | --- | --- |
| Set-top box or streaming stick | Power, remote keys, and active input where the device supports them. | Reuse the TV implementation. Verify the accessory category, pairing, and remote controls on a representative player. |
| Speaker, soundbar, or AV receiver | Mute and supported volume controls. Receivers can also use the TV input model for source selection. | Pilot a receiver with an HTTP control API. Check which controls appear in Home and Control Center. AirPlay audio delivery requires a separate implementation. |
| Multi-outlet faucet or shower controller | A primary `Faucet` service with linked `Valve` services for outlets such as overhead and hand shower. | Existing single faucets and shower heads already work as valve types. Verify outlet selection and independently reported flow on a multi-outlet fixture. |
| HomeKit router or mesh satellite | Network configuration and accessory access management on compatible network hardware. | Catalog gap for reference. Implementation would require a router integration capable of applying and reporting network policy. |

Apple distinguishes physical accessory categories from the services that supply their controls. Several media categories can share one implementation. [Apple accessory categories](https://developer.apple.com/documentation/homekit/accessory-category-types) · [Apple service types](https://developer.apple.com/documentation/homekit/accessory-service-types)

## Implementation and verification

1. **Follow the existing entry points.** Implement service construction and webhook handling in [the accessory modules](src/homekit/accessories/). Wire configuration and enumeration into [the platform](src/homekit/HttpWebHooksPlatform.js). Review [plugin registration](index.js) for each addition. Update [the UI schema](config.schema.json), [README examples](README.md), and [changelog](CHANGELOG.md) with each feature.
2. **Write down the webhook contract with each accessory.** Specify query keys, units, accepted values, cache-only reads, and the outbound action for each writable control. The [server](src/Server.js) dispatches by accessory ID. Reuse [the HTTP helper](src/Util.js) and its webhook-origin context to prevent a device report from sending a command back. Reject invalid new values before updating state. Preserve zero and false and leave omitted fields alone.
3. **Exercise both directions.** Use a local HTTP recorder and a temporary cache to verify Home writes, device reports, repeated reports, HTTP failures, and restart. Include a pre-0.2.0 or 0.2.0 configuration and populated legacy cache in regression checks. Test representative Homebridge 1.x and 2.x installations within the package’s declared compatibility range, using Node versions supported by each host.
4. **Run a pilot on a separate Homebridge instance.** Use a distinct bridge identity, webhook port, and cache directory. Verify pairing, Apple Home controls, physical feedback, and recovery after a device goes offline. Record the tested versions and hardware behavior alongside the example configuration before moving that feature to the household bridge.

## Release preparation

The independent package is `homebridge-http-webhooks-matter`. Tag the source commit for each release in the fork’s repository. Ship the GPLv3 license, upstream credits, dated change notices, and the corresponding source for the release. [Fork repository](https://github.com/fellowgeek/homebridge-http-webhooks-matter) · [Project license](LICENSE)

Rehearse migration from upstream 0.2.0 and from the earlier local Matter package. Check pairings, rooms, automations, and rollback on a test bridge. Record the Homebridge and controller versions alongside the results. [Installation and migration](README.md#installation)

For contributions back to upstream, branch from the upstream history and apply the relevant feature changes. Include the configuration example, regression results, and hardware observations. [Original repository](https://github.com/benzman81/homebridge-http-webhooks)
