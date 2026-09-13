import React, { useRef, useEffect } from 'react';
import { TouchableOpacity, Animated, StyleSheet } from 'react-native';
import { colors } from '../theme';

export default function ToggleSwitch({ value, onValueChange, disabled = false, onColor = colors.green }) {
  const anim = useRef(new Animated.Value(value ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(anim, {
      toValue: value ? 1 : 0,
      duration: 180,
      useNativeDriver: false,
    }).start();
  }, [value]);

  const trackColor = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [colors.border, onColor],
  });
  const knobLeft = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [3, 22],
  });

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      style={[styles.wrap, disabled && { opacity: 0.4 }]}
    >
      <Animated.View style={[styles.track, { backgroundColor: trackColor }]} />
      <Animated.View style={[styles.knob, { left: knobLeft }]} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  wrap: { width: 44, height: 25, justifyContent: 'center' },
  track: { position: 'absolute', width: 44, height: 25, borderRadius: 20 },
  knob: {
    position: 'absolute',
    width: 19,
    height: 19,
    borderRadius: 10,
    backgroundColor: '#fff',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
});
