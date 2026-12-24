# Swipe Tasker

Swipe up, down, left or right on the watch to send the corresponding Android broadcast action through Gadgetbridge. A configured swipe buzzes and returns to the clock. An unconfigured direction displays “No action” and stays in the app. Press the watch button to return to the clock without sending.

Enable **Debug mode: keep app open after sending** in the App Loader interface to test multiple swipes in one session. Each configured swipe still sends and buzzes. Swipes within 500 ms of the previous accepted swipe are ignored. Debug mode is off by default.

## Install and configure

1. Install Gadgetbridge on Android and pair the Bangle.js 2. Enable intent handling in Gadgetbridge as described in the [Gadgetbridge intent guide](https://www.espruino.com/Gadgetbridge#intents).
2. In an App Loader checkout containing this app, open Swipe Tasker and install it. For a local checkout, serve the App Loader using the repository's usual development workflow and select the app there.
3. Open the app's interface in App Loader. Enter an Android broadcast action for each direction and optionally a name for your reference. Save to watch. Reload from watch to verify the stored values.

## Quick Launch

After installing or updating Swipe Tasker, open **Settings → Apps → Quick Launch** and select **Swipe Tasker Up**, **Down**, **Left**, or **Right** for the desired gesture. Each entry reads the corresponding saved action when launched, sends it, buzzes and returns to the clock. A blank action sends nothing and gives a short buzz before returning to the clock. Debug mode applies to swipes inside Swipe Tasker only.

The four entries are installed and removed with Swipe Tasker. Updating retains the existing `swipetasker.json` configuration.

## Test with Tasker

1. In Tasker, create a Profile with **Event → System → Intent Received**. Set its Action to a unique string such as `com.example.bangle.UP`. Attach a task that displays a toast or flash.
2. Enter the same string for Up in the Swipe Tasker interface and save. Repeat with distinct action strings for the other directions as desired.
3. Open Swipe Tasker on the watch and swipe up. Check that the watch buzzes, returns to the clock, and Tasker runs the matching task. Enable debug mode and save if you want to test other directions without reopening the app.
4. Leave a direction blank and swipe that way. The watch should show “No action” and no broadcast should be sent.

Broadcast delivery depends on the phone connection, Gadgetbridge's intent permissions and Android/Tasker settings. The watch sends an action string with the `broadcastreceiver` target and no extras. A buzz confirms the watch attempted to send the action, not that Tasker received it.
