import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import type { AllyId } from '../game/types';

export function AllyPortrait({ id }: { id: AllyId }) {
  if (id === 'snake') {
    return <SnakePortrait />;
  }
  if (id === 'duck') {
    return <DuckPortrait />;
  }
  if (id === 'fox') {
    return <FoxPortrait />;
  }
  return <BeetlePortrait />;
}

function SnakePortrait() {
  const bounce = useSharedValue(0);

  useEffect(() => {
    bounce.value = withRepeat(withTiming(1, { duration: 520, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [bounce]);

  const springStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -10 * bounce.value }, { scaleY: 1 + 0.18 * bounce.value }],
  }));

  return (
    <View style={styles.frame} accessibilityLabel="Snake bouncing like a spring">
      <Animated.View style={[styles.snakeWrap, springStyle]}>
        <View style={styles.snakeHead} />
        <View style={styles.snakeCoil} />
        <View style={[styles.snakeCoil, styles.snakeCoilLow]} />
      </Animated.View>
    </View>
  );
}

function DuckPortrait() {
  return (
    <View style={styles.frame} accessibilityLabel="Duck">
      <View style={styles.duckBody} />
      <View style={styles.duckHead} />
      <View style={styles.duckBeak} />
    </View>
  );
}

function FoxPortrait() {
  return (
    <View style={styles.frame} accessibilityLabel="Fox">
      <View style={styles.foxBody} />
      <View style={styles.foxHead} />
      <View style={styles.foxEarLeft} />
      <View style={styles.foxEarRight} />
    </View>
  );
}

function BeetlePortrait() {
  return (
    <View style={styles.frame} accessibilityLabel="Beetle">
      <View style={styles.beetleBody} />
      <View style={styles.beetleHead} />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  snakeWrap: {
    alignItems: 'center',
    justifyContent: 'flex-end',
    height: 44,
  },
  snakeHead: {
    width: 16,
    height: 12,
    borderRadius: 8,
    backgroundColor: '#3D8B4F',
    marginBottom: 2,
  },
  snakeCoil: {
    width: 28,
    height: 10,
    borderRadius: 8,
    borderWidth: 3,
    borderColor: '#1F6B3A',
    backgroundColor: '#8FCB7A',
  },
  snakeCoilLow: {
    width: 34,
    marginTop: 2,
  },
  duckBody: {
    width: 28,
    height: 18,
    borderRadius: 12,
    backgroundColor: '#E0C36A',
    marginTop: 10,
  },
  duckHead: {
    position: 'absolute',
    top: 10,
    right: 12,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#F4F1E4',
  },
  duckBeak: {
    position: 'absolute',
    top: 15,
    right: 6,
    width: 8,
    height: 5,
    borderRadius: 2,
    backgroundColor: '#C9842A',
  },
  foxBody: {
    width: 30,
    height: 16,
    borderRadius: 10,
    backgroundColor: '#C46A2D',
    marginTop: 14,
  },
  foxHead: {
    position: 'absolute',
    top: 12,
    width: 18,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#D9843F',
  },
  foxEarLeft: {
    position: 'absolute',
    top: 6,
    left: 16,
    width: 8,
    height: 10,
    backgroundColor: '#C46A2D',
    transform: [{ rotate: '-20deg' }],
  },
  foxEarRight: {
    position: 'absolute',
    top: 6,
    right: 16,
    width: 8,
    height: 10,
    backgroundColor: '#C46A2D',
    transform: [{ rotate: '20deg' }],
  },
  beetleBody: {
    width: 26,
    height: 20,
    borderRadius: 12,
    backgroundColor: '#3B2F2A',
    marginTop: 8,
  },
  beetleHead: {
    position: 'absolute',
    top: 10,
    width: 12,
    height: 10,
    borderRadius: 6,
    backgroundColor: '#5E5848',
  },
});
