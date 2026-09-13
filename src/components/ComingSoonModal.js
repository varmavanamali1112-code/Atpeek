import React from 'react';
import { View, Text, TouchableOpacity, Modal, StyleSheet } from 'react-native';
import { colors, fonts } from '../theme';
import { LockIcon } from './Icon';
import { useToast } from './Toast';

/**
 * The one Coming Soon experience used everywhere Goods is locked - the
 * brief is explicit that every locked Goods surface should use this same
 * component rather than each screen inventing its own message.
 *
 * Usage: control visibility from the parent screen's state, pass
 * onExploreServices to switch that screen back to the Services tab (or
 * navigate there, depending on where this is triggered from).
 */
export default function ComingSoonModal({ visible, onClose, onExploreServices }) {
  const showToast = useToast();

  const notifyMe = () => {
    showToast("We'll let you know the moment Goods launches ✓");
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.lockCircle}>
            <LockIcon size={26} color={colors.black} />
          </View>
          <Text style={styles.title}>Goods Coming Soon</Text>
          <Text style={styles.body}>We're getting local goods ready for Atpeek.</Text>
          <Text style={styles.bodySub}>Services are available now. Discover trusted professionals near you.</Text>

          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => { onClose(); onExploreServices && onExploreServices(); }}
          >
            <Text style={styles.primaryBtnText}>Explore Services</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondaryBtn} onPress={notifyMe}>
            <Text style={styles.secondaryBtnText}>Notify Me</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(10,12,14,0.5)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.white, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 28, alignItems: 'center' },
  lockCircle: { width: 56, height: 56, borderRadius: 18, backgroundColor: colors.teal, justifyContent: 'center', alignItems: 'center', marginBottom: 18 },
  title: { fontFamily: fonts.display, fontSize: 19, color: colors.black, marginBottom: 10 },
  body: { fontSize: 14, color: colors.black, textAlign: 'center', marginBottom: 6, fontWeight: '600' },
  bodySub: { fontSize: 13, color: colors.grey, textAlign: 'center', lineHeight: 19, marginBottom: 26 },
  primaryBtn: { backgroundColor: colors.teal, borderRadius: 14, paddingVertical: 15, alignItems: 'center', width: '100%', marginBottom: 10 },
  primaryBtnText: { fontFamily: fonts.display, fontWeight: '700', fontSize: 14, color: colors.black },
  secondaryBtn: { paddingVertical: 8 },
  secondaryBtnText: { fontSize: 13, fontWeight: '700', color: colors.grey },
});
