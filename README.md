# TouchGrass

TouchGrass is a cross-platform incremental game for iPhone and Android. Walking and other exercise earn **’Gress**, which you spend on upgrades that raise how much each step is worth.

This first playable version keeps progress on the device, reads steps and workouts from Apple Health or Health Connect, and includes a development simulator so the loop can be tested without real health data.

## Why Expo / React Native

Chris asked for one codebase that ships to both iPhone and Android. TouchGrass uses **Expo (React Native) with TypeScript** because:

- One TypeScript app targets iOS, Android, and a web preview used for development.
- Expo config plugins cover HealthKit and Health Connect without maintaining two native apps.
- The game rules live in plain TypeScript, so conversion, upgrades, and double-counting can be tested without a phone.
- `react-native-health-connect` 5.x matches Expo SDK 58’s React Native 0.88. Version 6 needs React Native 0.89, which this SDK does not ship yet.

Flutter would also work. Expo was the better fit here because the health libraries, config plugins, and web/dev simulator path are already aligned with a first playable build.

HealthKit and Health Connect are native modules. **Expo Go cannot load them.** Use a development build on a device, or the in-app simulator / web preview while iterating.

## Run it

```bash
npm install
npm test
npx expo start
```

### Web preview (simulator)

```bash
npx expo start --web
```

The web build always uses the development simulator. Open **Settings**, add steps or workouts, then buy upgrades on the **Upgrades** tab.

### iPhone

1. Use macOS with Xcode, or EAS Build.
2. Enable the HealthKit capability on the App ID `com.touchgrass.app` (or your own bundle id).
3. Create a development build:

```bash
npx expo prebuild --platform ios
npx expo run:ios
# or
npx eas build --profile development --platform ios
```

4. Launch the dev client, allow Apple Health read access for steps, workouts, and active energy.

A physical iPhone is required for real Health data. The iOS Simulator has little or no Health history.

### Android

1. Install Android Studio / SDK, or use EAS Build.
2. Health Connect needs `minSdkVersion` 26. On Android 13 and older, install the Health Connect app.
3. Create a development build:

```bash
npx expo prebuild --platform android
npx expo run:android
# or
npx eas build --profile development --platform android
```

4. Allow read access for steps, exercise sessions, and active calories.

On a Play Store release, declare Health Connect data access in Play Console.

## Conversion rules

The base value of **’Gress** is one pedometer step:

- Before upgrades or other multipliers, **1 step = 1 ’Gress**.
- One ’Gress therefore represents the calories burned by one step.
- Upgrades raise the current multiplier (shown in the app as ’Gress per step). They do not change the definition of the base unit.

A non-step workout earns:

```
workout ’Gress = (workout kcal / kcal in one step) × current multipliers
```

If a workout burns twice the calories of one step, it earns 2 ’Gress before upgrades. After a multiplier of 1.10, that same workout earns 2.20 ’Gress.

### Calories in one step

The calories-per-step estimate is **not** a second currency rate. It is only used to turn workout calories into step-equivalents.

TouchGrass uses **0.04 kcal per step**, a common estimate for a ~70 kg adult walking at an ordinary pace (about 400 kcal per 10,000 steps). The app does not read body weight, so every player uses this same value when converting workouts.

### Workouts with recorded calories

When Apple Health or Health Connect provides active energy for the workout, that value is used as `workout kcal`.

### Workouts with no calorie data

If active energy is missing, TouchGrass estimates calories with the MET formula for a 70 kg adult:

```
kcal = MET × 3.5 × 70 × minutes / 200
```

| Activity | MET used |
| --- | --- |
| Yoga, stretching, Pilates | 3.0 |
| Strength training | 5.0 |
| Cycling | 7.5 |
| Swimming, rowing | 7.0 |
| HIIT | 8.0 |
| Elliptical | 5.0 |
| Dance | 5.5 |
| Anything else | 5.0 |

Sessions shorter than 1 minute with no calorie data pay nothing.

### Step-based workouts

Walk, run, hike, stairs, treadmill run, wheelchair, and snowshoe sessions pay **0 extra ’Gress**. Their steps are already in the daily step total.

Daily step totals use HealthKit / Health Connect **aggregate** queries, which already merge overlapping phone and watch samples.

### Avoiding double counts

1. The day’s step total is the source of truth for walking.
2. A watermark stores how many of today’s (and yesterday’s) steps have already been paid. Re-syncing never pays the same steps twice.
3. If the last sync was yesterday, leftover steps from yesterday are credited before today’s total.
4. Step-based workouts are recorded as seen and pay nothing extra.
5. Each non-step workout id is credited once.

If a health total later drops, TouchGrass keeps the higher watermark and does not claw ’Gress back.

## Upgrades

Before upgrades, the multiplier is **1.00**, so each step pays **1 ’Gress**.

Each upgrade is repeatable. Cost after `n` purchases is `floor(baseCost × growth^n)`.

| Upgrade | Effect | Base cost | Cost growth |
| --- | --- | --- | --- |
| Walking Stick | +0.10 ’Gress/step | 25 | 1.15 |
| Trail Shoes | +0.25 ’Gress/step | 80 | 1.18 |
| Park Pass | +0.50 ’Gress/step | 250 | 1.20 |
| Sunrise Club | +1.00 ’Gress/step | 800 | 1.22 |

Upgrades apply to steps and workouts credited **after** the purchase. Earlier earnings are not recalculated.

## Permissions and the simulator

- The Meadow screen explains why health access is needed and can request it.
- Android reports a real grant or denial. After a denial, Settings can open Health Connect.
- iOS never tells an app that Health **read** access was denied. A denied read looks like zero data. The app still offers a path back to Health settings.
- If Health Connect is missing or outdated, the app says so and links out to install or update it.
- In development (`__DEV__`) and on web, **Settings → Development simulator** can add steps, a walk, or a ride. A recorded walk adds steps and does not pay a second workout bonus.

Progress, upgrade counts, watermarks, and credited workout ids are stored on device with AsyncStorage.

## What Chris still needs to do

- Enroll in the Apple Developer Program, enable HealthKit on the App ID, and test on a physical iPhone.
- Create a Play Console listing, complete the Health Connect declaration, and test on a physical Android phone with Health Connect data.
- Replace `com.touchgrass.app` if you want a different bundle id / application id.
- Add a privacy policy URL before store review. Health Connect’s permission sheet expects one.
