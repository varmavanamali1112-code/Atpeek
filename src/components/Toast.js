import React, { createContext, useContext, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, Text } from 'react-native';
import { colors, fonts } from '../theme';

// useNativeDriver:true is incompatible with react-native-web - the
// animation fails silently there, leaving opacity permanently at 0 (the
// toast's message state updates correctly, it's just invisible forever).
// Real native builds keep the performance benefit; web falls back to the
// JS-driven animation, which is the only one that actually works there.
const NATIVE_DRIVER = Platform.OS !== 'web';

const ToastContext = createContext(() => {});

export function ToastProvider({ children }) {
  const [message, setMessage] = useState('');
  const opacity = useRef(new Animated.Value(0)).current;
  const timerRef = useRef(null);

  const showToast = (msg) => {
    setMessage(msg);
    Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: NATIVE_DRIVER }).start();
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: 250, useNativeDriver: NATIVE_DRIVER }).start();
    }, 2200);
  };

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      <Animated.View pointerEvents="none" style={[styles.toast, { opacity }]}>
        <Text style={styles.text}>{message}</Text>
      </Animated.View>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    bottom: 100,
    left: 24,
    right: 24,
    backgroundColor: colors.black,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 16,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  text: { color: '#fff', fontSize: 12, textAlign: 'center', fontFamily: fonts.bodyMedium },
});
