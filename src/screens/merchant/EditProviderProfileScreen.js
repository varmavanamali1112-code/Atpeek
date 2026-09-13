import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { colors, fonts } from '../../theme';
import { ChevronLeft } from '../../components/Icon';
import { useToast } from '../../components/Toast';
import { useAppState } from '../../state/AppState';
import { updateProviderProfile } from '../../supabase/data';

export default function EditProviderProfileScreen({ navigation }) {
  const { merchantId, stores } = useAppState();
  const myStore = stores.find((s) => s.id === merchantId);
  const showToast = useToast();

  const [aboutText, setAboutText] = useState(myStore?.aboutText || '');
  const [experienceYears, setExperienceYears] = useState(myStore?.experienceYears ? String(myStore.experienceYears) : '');
  const [workingHours, setWorkingHours] = useState(myStore?.workingHours || '');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await updateProviderProfile(merchantId, {
        aboutText: aboutText.trim(),
        experienceYears: experienceYears ? parseInt(experienceYears, 10) : null,
        workingHours: workingHours.trim(),
      });
      showToast('Profile updated ✓');
      navigation.goBack();
    } catch (err) {
      showToast(err.message || 'Could not save your profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} accessibilityLabel="Go back" accessibilityRole="button"><ChevronLeft /></TouchableOpacity>
        <Text style={styles.title}>Edit My Profile</Text>
        <View style={{ width: 17 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 40 }}>
        <Text style={styles.hint}>This is what customers see on your public profile when they're deciding whether to request your services.</Text>

        <Text style={styles.fieldLabel}>About</Text>
        <TextInput
          style={styles.textArea}
          multiline
          numberOfLines={4}
          placeholder="Tell customers about your work, what makes you reliable, and what you specialise in."
          value={aboutText}
          onChangeText={setAboutText}
        />

        <Text style={styles.fieldLabel}>Years of Experience</Text>
        <TextInput
          style={styles.input}
          keyboardType="numeric"
          placeholder="e.g. 5"
          value={experienceYears}
          onChangeText={setExperienceYears}
        />

        <Text style={styles.fieldLabel}>Working Hours</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. Mon-Sat, 9 AM - 7 PM"
          value={workingHours}
          onChangeText={setWorkingHours}
        />

        <TouchableOpacity style={styles.saveBtn} onPress={save} disabled={saving}>
          <Text style={styles.saveBtnText}>{saving ? 'Saving...' : 'Save Profile'}</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 18, paddingTop: 50, backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.border },
  title: { fontFamily: fonts.display, fontSize: 16, color: colors.black },
  hint: { fontSize: 12.5, color: colors.grey, lineHeight: 18, marginBottom: 20 },
  fieldLabel: { fontSize: 11, fontWeight: '700', color: colors.grey, textTransform: 'uppercase', marginBottom: 8, marginTop: 6 },
  textArea: { borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.white, borderRadius: 12, padding: 12, fontSize: 13, minHeight: 90, textAlignVertical: 'top', marginBottom: 6 },
  input: { borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.white, borderRadius: 12, padding: 12, fontSize: 13, marginBottom: 6 },
  saveBtn: { backgroundColor: colors.teal, borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginTop: 20 },
  saveBtnText: { fontFamily: fonts.display, fontWeight: '700', fontSize: 14.5, color: colors.black },
});
