# TouchGrass

TouchGrass is a cross-platform incremental game for iPhone and Android. Walking and other exercise earn **’Gress**, which you spend on allies and equipment that raise later earnings.

This first playable version keeps progress on the device, reads steps and workouts from Apple Health or Health Connect, and includes a development simulator so the loop can be tested without real health data.

## Why Expo / React Native

Chris asked for one codebase that ships to both iPhone and Android. TouchGrass uses **Expo (React Native) with TypeScript** because:

- One TypeScript app targets iOS, Android, and a web preview used for development.
- Expo config plugins cover HealthKit and Health Connect without maintaining two native apps.
- The game rules live in plain TypeScript, so conversion, allies, equipment, and double-counting can be tested without a phone.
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

The web build always uses the development simulator. Open **Profile**, add steps or workouts, then buy allies and equipment.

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

4. Launch the dev client, allow Apple Health read access for steps, workouts, and active energy, and allow Motion if asked.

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

4. Allow read access for steps, exercise sessions, and active calories, plus activity recognition for live steps.

On a Play Store release, declare Health Connect data access in Play Console.

## Tabs

- **Status:** ’Gress balance, today’s steps, current step rate, and recent earnings.
- **Allies:** the main ’Gress multiplier. Allies raise every exercise.
- **Equipment:** multipliers for specific exercise types.
- **Profile:** True ’Gress, health permissions, and the development simulator.

## Conversion rules

The base value of **’Gress** is one pedometer step:

- Before allies, equipment, or other multipliers, **1 step = 1 ’Gress**.
- One ’Gress therefore represents the calories burned by one step.
- Multipliers do not change the definition of the base unit.

A non-step workout earns:

```
workout ’Gress = (workout kcal / kcal in one step) × ally rate × matching equipment multiplier
```

Steps earn:

```
step ’Gress = new steps × ally rate × step equipment multiplier
```

If a workout burns twice the calories of one step, it earns 2 True ’Gress. Allies treat those 2 step-equivalents as 2 steps. If matching equipment also applies, that equipment multiplier is applied after the ally rate.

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

## True ’Gress

**True ’Gress** is the lifetime total earned **before** allies, equipment, or other multipliers:

- Each credited step adds 1 True ’Gress.
- A non-step workout adds `workout kcal / 0.04` True ’Gress.
- Spending ’Gress does not reduce True ’Gress.
- The spendable balance and lifetime ’Gress still include multipliers.

The value is stored on the save as `trueGress`. Older saves without that field are migrated: if no allies are owned, True ’Gress equals lifetime ’Gress; if allies are already owned, it is approximated as `lifetimeGress / current ally multiplier` because historical rates were not stored.

True ’Gress is shown on the **Profile** tab.

## Live step updates

While the app is open, TouchGrass updates steps promptly instead of waiting for the old 60-second refresh. The watermark still prevents paying the same steps twice. Steps taken while the app was closed are credited on the next full health sync.

- **iPhone:** Core Motion (`expo-sensors` Pedometer) streams steps while the app is foregrounded, and today’s Core Motion total is merged with the HealthKit day total. HealthKit also notifies the app when the step store changes. Motion permission is requested for the live pedometer.
- **Android:** Health Connect cannot stream or observe step changes. While the app is open, the hardware step counter supplies live deltas, and Health Connect is re-read on each tick plus every 3 seconds so delayed writer-app updates still arrive. `ACTIVITY_RECOGNITION` is required for the pedometer. If the pedometer is unavailable, the 3-second Health Connect poll is the fallback.
- **Simulator / web:** simulator changes apply immediately. Profile can start a live walk that adds steps every second.

Workouts are still refreshed on launch, when the app returns to the foreground, and once a minute while open. Live pedometer updates stop in the background, which is a platform limit.

## Allies

Each ally provides:

```
ally ’Gress per step = legs × highest purchased upgrade level × level-threshold multipliers
```

If an ally has not been purchased, its highest level is 0 and it adds nothing. Allies also apply to Apple Health / Health Connect exercises: a workout worth 100 step-equivalents is treated as 100 steps.

Allies are animals. Chris has not named the full list, so the current roster is a **starter set** in `src/game/constants.ts`. Mechanical values are editable data.

The snake is shown as a snake bouncing like a spring. Player-facing text does not describe the snake as having a leg. Mechanically the snake still uses a value of 1 in the ally formula. Ally cards do **not** display leg counts or the snake’s mechanical value. Each card shows the character description, that ally’s ’Gress per step, and its level.

### Starter roster

| Ally | Mechanical value | Notes |
| --- | --- | --- |
| Snake | 1 | Shown as a bouncing snake; cards do not mention legs |
| Duck | 2 | Starter two-legged animal |
| Fox | 4 | Starter four-legged animal |
| Beetle | 6 | Starter bug; other bugs may have more than 6 legs |

Older saves that used Walking Stick, Trail Shoes, Park Pass, and Sunrise Club map onto Snake, Duck, Fox, and Beetle, keeping the purchased level.

### Placeholder values currently on screen

Upgrade levels, costs, thresholds, and ally combination are still placeholders:

| Field | Placeholder |
| --- | --- |
| Upgrade levels | 1 through 5 |
| Level costs | 25, 40, 60, 90, 130 |
| Threshold | level 5 grants ×1.25 |
| Combining allies | base 1 ’Gress/step + sum of ally contributions |

With those placeholders, Snake at level 1 adds 1 ’Gress per step, so the ally rate becomes 2. Beetle at level 1 adds 6. Snake at level 5 adds `1 × 5 × 1.25 = 6.25`.

Upgrade buttons show the next level’s real ’Gress/step increase, including a threshold that the next level would trigger. For example, Snake from level 4 to 5 adds `+2.25 'Gress/step` because level 5 applies the ×1.25 threshold. Equipment buy buttons show the percent bonus that purchase adds.

### Open questions for Chris

1. What is the full ally roster beyond this starter set?
2. What upgrade levels exist for each ally, and what does each level cost?
3. What are the level thresholds, and what multiplier does each threshold grant?
4. If several thresholds are reached, are their multipliers multiplied together, added, or is only the highest used?
5. How do several allies combine: add their ’Gress-per-step values, multiply them, or some other rule?
6. Does the base 1 ’Gress per step remain after allies are purchased, or do allies replace that base rate?
7. Is there a maximum ally level?
8. Should any starter animals be renamed once the full list is chosen?

## Equipment

Equipment multiplies ’Gress earned under certain circumstances. The set lives in `src/game/constants.ts` so later items are easy to add.

**Boots of Speed** are the first named item. They multiply ’Gress gained while the player is moving at jogging speed or faster.

### Placeholder Boots values

Chris has not specified the threshold or multiplier. These are labeled placeholders:

| Field | Placeholder |
| --- | --- |
| Jogging threshold | **2.2 m/s** (about 7.9 km/h or 4.9 mph) |
| Boots bonus | **+25%** per copy, applied only to ’Gress earned during jogging-or-faster movement |

### How speed is estimated

1. If the platform provides pace or speed, that value is used. On iPhone this is a recent Apple Health walking or running speed sample. On Android this is a recent Health Connect `Speed` sample when that read permission is granted.
2. Otherwise the accelerometer estimates cadence from step-like peaks, then `speed = cadence × 1.05 m` using a placeholder stride.
3. Movement at or above 2.2 m/s counts as jogging or faster.

Expo’s pedometer API does not expose live pace, so platform speed comes from the health store when a fresh sample exists, and the accelerometer covers the live gap.

The Boots bonus applies only to steps credited while the app is open and motion currently indicates jogging or faster. Steps synced later from when the app was closed do not get the Boots bonus, because accelerometer history is not available. Workouts are not boosted just because the player is jogging at sync time.

If motion permission is denied, Boots of Speed stay inactive and the Equipment screen offers a way to request access again. Other equipment still works.

On web and in the simulator, **Profile → Simulate jogging speed** marks later simulated steps as jogging so the bonus can be tested.

| Equipment | Boosts | Bonus per copy | Base cost | Cost growth |
| --- | --- | --- | --- | --- |
| Boots of Speed | jogging or faster | +25% | 50 | 1.18 |
| Trail Poles | steps | +10% | 40 | 1.16 |
| Cycling Gloves | cycling | +20% | 60 | 1.18 |
| Swim Cap | swimming | +20% | 60 | 1.18 |
| Lifting Straps | strength training | +20% | 70 | 1.18 |
| Yoga Mat | yoga, Pilates, stretching | +15% | 50 | 1.16 |

Allies and equipment apply to earnings credited **after** the purchase. Earlier earnings are not recalculated.

## Permissions and the simulator

- The Status screen explains why health access is needed and can request it.
- Android reports a real grant or denial. After a denial, Profile can open Health Connect.
- iOS never tells an app that Health **read** access was denied. A denied read looks like zero data. The app still offers a path back to Health settings.
- If Health Connect is missing or outdated, the app says so and links out to install or update it.
- In development (`__DEV__`) and on web, **Profile → Development simulator** can add steps, a walk, a ride, or a live walk. A recorded walk adds steps and does not pay a second workout bonus.

Progress, ally counts, equipment counts, watermarks, credited workout ids, and True ’Gress are stored on device with AsyncStorage. Older saves that stored the general upgrades under `upgrades`, or the previous ally ids, are mapped onto the animal roster.

## What Chris still needs to do

- Enroll in the Apple Developer Program, enable HealthKit on the App ID, and test on a physical iPhone.
- Create a Play Console listing, complete the Health Connect declaration, and test on a physical Android phone with Health Connect data.
- Replace `com.touchgrass.app` if you want a different bundle id / application id.
- Add a privacy policy URL before store review. Health Connect’s permission sheet expects one.
- Confirm the placeholder jogging threshold, stride estimate, and Boots of Speed multiplier.
- Rename or retune the remaining starter equipment as more examples arrive.
- Name the full ally roster and replace the placeholder upgrade levels, costs, thresholds, and combination rule.
- Keep snake player-facing copy and art free of any claim that the snake has a leg.
