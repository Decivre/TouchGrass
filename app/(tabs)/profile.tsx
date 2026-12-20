import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { formatGress, formatTrueGress } from '@/src/game/engine';
import { useGame } from '@/src/state/GameProvider';
import {
  addSimulatedSteps,
  addSimulatedWorkout,
  isLiveWalkRunning,
  resetSimulator,
  setSimulatedJogging,
  startSimulatedLiveWalk,
  stopSimulatedLiveWalk,
} from '@/src/health/simulator';
import { loadSimulatorState } from '@/src/health/simulator';
import { usePalette } from '@/src/ui/theme';

export default function ProfileScreen() {
  const palette = usePalette();
  const {
    save,
    permission,
    sourceLabel,
    simulatorAvailable,
    setUseSimulator,
    requestHealthAccess,
    openHealthSettings,
    syncNow,
  } = useGame();
  const [busy, setBusy] = useState(false);
  const [liveWalk, setLiveWalk] = useState(isLiveWalkRunning());
  const [simulateJogging, setSimulateJoggingState] = useState(false);

  useEffect(() => {
    void loadSimulatorState().then((state) => setSimulateJoggingState(state.simulateJogging));
  }, []);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
      await syncNow();
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView style={{ backgroundColor: palette.background }} contentContainerStyle={styles.content}>
      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
        <Text style={[styles.title, { color: palette.text }]}>True ’Gress</Text>
        <Text style={[styles.body, { color: palette.muted }]}>
          Lifetime ’Gress earned before allies, equipment, or other multipliers. Spending does not reduce it.
        </Text>
        <Text style={[styles.trueValue, { color: palette.gold }]}>{formatTrueGress(save.trueGress)}</Text>
        <Text style={[styles.body, { color: palette.muted }]}>Lifetime earned {formatGress(save.lifetimeGress)}</Text>
      </View>

      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
        <Text style={[styles.title, { color: palette.text }]}>Health source</Text>
        <Text style={[styles.body, { color: palette.muted }]}>
          Reading from {sourceLabel}. Permission status: {permission}.
        </Text>
        <Pressable style={[styles.button, { backgroundColor: palette.tint }]} onPress={() => void requestHealthAccess()}>
          <Text style={styles.buttonText}>Request health access</Text>
        </Pressable>
        <Pressable style={[styles.secondary, { borderColor: palette.border }]} onPress={() => void openHealthSettings()}>
          <Text style={[styles.secondaryText, { color: palette.text }]}>Open health settings</Text>
        </Pressable>
      </View>

      {simulatorAvailable ? (
        <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: palette.text }]}>Development simulator</Text>
              <Text style={[styles.body, { color: palette.muted }]}>
                Play without real health data. Hidden in production native builds.
              </Text>
            </View>
            <Switch value={save.useSimulator} onValueChange={(value) => void setUseSimulator(value)} />
          </View>
          <Pressable
            disabled={busy}
            style={[styles.button, { backgroundColor: palette.tint }]}
            onPress={() => void run(async () => addSimulatedSteps(250).then(() => undefined))}>
            <Text style={styles.buttonText}>Add 250 steps</Text>
          </Pressable>
          <Pressable
            disabled={busy}
            style={[styles.button, { backgroundColor: palette.tint }]}
            onPress={() => void run(async () => addSimulatedSteps(1000).then(() => undefined))}>
            <Text style={styles.buttonText}>Add 1,000 steps</Text>
          </Pressable>
          <Pressable
            disabled={busy}
            style={[styles.button, { backgroundColor: palette.tint }]}
            onPress={() => void run(async () => addSimulatedWorkout('walking', 20, 90).then(() => undefined))}>
            <Text style={styles.buttonText}>Record a 20-minute walk</Text>
          </Pressable>
          <Pressable
            disabled={busy}
            style={[styles.button, { backgroundColor: palette.tint }]}
            onPress={() => void run(async () => addSimulatedWorkout('cycling', 30, 240).then(() => undefined))}>
            <Text style={styles.buttonText}>Record a 30-minute ride</Text>
          </Pressable>
          <Pressable
            disabled={busy}
            style={[styles.button, { backgroundColor: palette.tint }]}
            onPress={() => void run(async () => addSimulatedWorkout('yoga', 20, null).then(() => undefined))}>
            <Text style={styles.buttonText}>Record yoga with no calorie data</Text>
          </Pressable>
          <Pressable
            disabled={busy}
            style={[styles.button, { backgroundColor: palette.tint }]}
            onPress={() => {
              const next = !simulateJogging;
              setSimulateJoggingState(next);
              void setSimulatedJogging(next);
            }}>
            <Text style={styles.buttonText}>{simulateJogging ? 'Stop simulated jogging' : 'Simulate jogging speed'}</Text>
          </Pressable>
          <Pressable
            disabled={busy}
            style={[styles.button, { backgroundColor: palette.tint }]}
            onPress={() => {
              if (liveWalk) {
                stopSimulatedLiveWalk();
                setLiveWalk(false);
              } else {
                startSimulatedLiveWalk();
                setLiveWalk(true);
              }
            }}>
            <Text style={styles.buttonText}>{liveWalk ? 'Stop live walk' : 'Start live walk'}</Text>
          </Pressable>
          <Pressable
            disabled={busy}
            style={[styles.secondary, { borderColor: palette.border }]}
            onPress={() => {
              setLiveWalk(false);
              void run(async () => resetSimulator().then(() => undefined));
            }}>
            <Text style={[styles.secondaryText, { color: palette.text }]}>Reset simulator totals</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
        <Text style={[styles.title, { color: palette.text }]}>Privacy</Text>
        <Text style={[styles.body, { color: palette.muted }]}>
          TouchGrass reads steps, workouts, and active energy so exercise can become ’Gress. The app does not write to
          Apple Health or Health Connect, and it does not send health data to a server.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 14, paddingBottom: 40 },
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 10 },
  title: { fontSize: 16, fontWeight: '700' },
  body: { fontSize: 14, lineHeight: 20 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  button: { borderRadius: 999, alignItems: 'center', paddingVertical: 12 },
  buttonText: { color: '#fff', fontWeight: '700' },
  secondary: { borderRadius: 999, borderWidth: 1, alignItems: 'center', paddingVertical: 12 },
  secondaryText: { fontWeight: '700' },
  trueValue: { fontSize: 22, fontWeight: '800' },
});
