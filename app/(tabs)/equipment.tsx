import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { EQUIPMENT, JOGGING_SPEED_MPS } from '@/src/game/constants';
import { equipmentCost, formatGress } from '@/src/game/engine';
import type { ExerciseTag } from '@/src/game/types';
import { useGame } from '@/src/state/GameProvider';
import { usePalette } from '@/src/ui/theme';

const TAG_LABELS: Record<ExerciseTag, string> = {
  steps: 'steps',
  cycling: 'cycling',
  swimming: 'swimming',
  strength: 'strength training',
  mindBody: 'yoga, Pilates, and stretching',
};

export default function EquipmentScreen() {
  const palette = usePalette();
  const { save, purchaseEquipment, motionPermission, jogging, requestMotionAccess } = useGame();

  return (
    <ScrollView style={{ backgroundColor: palette.background }} contentContainerStyle={styles.content}>
      <Text style={[styles.balance, { color: palette.gold }]}>{formatGress(save.gress)}</Text>
      <Text style={[styles.help, { color: palette.muted }]}>
        Equipment multiplies ’Gress under the circumstances listed on each item. Boots of Speed use motion sensors and
        only boost earnings while you are jogging or faster.
      </Text>

      {motionPermission === 'denied' || motionPermission === 'unknown' ? (
        <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
          <Text style={[styles.name, { color: palette.text }]}>
            {motionPermission === 'denied' ? 'Motion access is off' : 'Motion access is needed'}
          </Text>
          <Text style={[styles.body, { color: palette.muted }]}>
            Boots of Speed cannot tell when you are jogging until motion access is allowed. Other equipment still works.
          </Text>
          <Pressable style={[styles.buy, { backgroundColor: palette.tint }]} onPress={() => void requestMotionAccess()}>
            <Text style={[styles.buyText, { color: '#fff' }]}>Allow motion access</Text>
          </Pressable>
        </View>
      ) : null}

      {motionPermission === 'unavailable' ? (
        <Text style={[styles.help, { color: palette.muted }]}>
          This preview cannot read the accelerometer. Use Profile → Simulate jogging speed to test Boots of Speed.
        </Text>
      ) : null}

      {motionPermission === 'granted' ? (
        <Text style={[styles.help, { color: palette.muted }]}>
          Motion: {jogging ? 'jogging or faster' : 'below jogging speed'} · placeholder threshold {JOGGING_SPEED_MPS} m/s
        </Text>
      ) : null}

      {EQUIPMENT.map((item) => {
        const owned = save.equipment[item.id];
        const cost = equipmentCost(item.id, owned);
        const affordable = save.gress >= cost;
        const bonusLabel =
          item.condition === 'joggingOrFaster'
            ? `+${Math.round(item.bonus * 100)}% while jogging or faster`
            : `+${Math.round(item.bonus * 100)}% for ${item.tags.map((tag) => TAG_LABELS[tag]).join(', ')}`;
        return (
          <View key={item.id} style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <View style={styles.header}>
              <Text style={[styles.name, { color: palette.text }]}>{item.name}</Text>
              <Text style={[styles.owned, { color: palette.muted }]}>Owned {owned}</Text>
            </View>
            <Text style={[styles.body, { color: palette.muted }]}>{item.description}</Text>
            <Text style={[styles.effect, { color: palette.tint }]}>{bonusLabel}</Text>
            <Pressable
              disabled={!affordable}
              onPress={() => void purchaseEquipment(item.id)}
              style={[styles.buy, { backgroundColor: affordable ? palette.tint : palette.border }]}>
              <Text style={[styles.buyText, { color: affordable ? '#fff' : palette.muted }]}>
                Buy for {formatGress(cost)} · +{Math.round(item.bonus * 100)}%
              </Text>
            </Pressable>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 14, paddingBottom: 40 },
  balance: { fontSize: 28, fontWeight: '800' },
  help: { fontSize: 14, lineHeight: 20 },
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 8 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { fontSize: 18, fontWeight: '800' },
  owned: { fontSize: 13, fontWeight: '600' },
  body: { fontSize: 14, lineHeight: 20 },
  effect: { fontSize: 14, fontWeight: '700' },
  buy: { marginTop: 4, borderRadius: 999, alignItems: 'center', paddingVertical: 12 },
  buyText: { fontWeight: '700' },
});
