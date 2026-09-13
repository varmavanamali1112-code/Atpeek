import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Image, ActivityIndicator, StyleSheet, BackHandler } from 'react-native';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import { colors, fonts } from '../../theme';
import { reverseGeocode } from '../../utils/geocoding';
import { ChevronLeft } from '../../components/Icon';
import { useToast } from '../../components/Toast';
import { useAppState } from '../../state/AppState';
import { submitServiceRequest, uploadRequestPhoto, attachRequestPhotos, publishServiceRequest, discardServiceRequest, deleteRequestPhotos, subscribeToSavedLocations } from '../../supabase/data';
import { SERVICE_CATEGORIES } from '../../constants/serviceCategories';

const TIME_SLOTS = ['Morning (9 AM - 12 PM)', 'Afternoon (12 PM - 4 PM)', 'Evening (4 PM - 8 PM)', 'Flexible / Any time'];
const TOTAL_STEPS = 7;

// Next 7 days as selectable chips - avoids needing a calendar-picker
// native dependency that might not be installed, which matters given
// this app is being tested purely through Expo Go on a phone with no
// computer available to rebuild a native module.
function localDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function buildDateOptions() {
  const days = [];
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  for (let i = 0; i < 7; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    const label = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
    days.push({ value: localDateKey(d), label });
  }
  return days;
}
const DATE_OPTIONS = buildDateOptions();

export default function PostRequestScreen({ navigation, route }) {
  const { customerProfile } = useAppState();
  const showToast = useToast();

  const [step, setStep] = useState(1);
  const [category, setCategory] = useState(route?.params?.category || null);
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState([]); // local { uri } objects, uploaded only on final submit
  const [address, setAddress] = useState(customerProfile?.savedAddress || '');
  const [coords, setCoords] = useState(null);
  const [locating, setLocating] = useState(false);
  const [preferredDate, setPreferredDate] = useState(DATE_OPTIONS[0].value);
  const [preferredTime, setPreferredTime] = useState(null);
  const [budget, setBudget] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null); // { current, total } while photos are uploading
  const [savedLocations, setSavedLocations] = useState([]);

  useEffect(() => {
    const unsub = subscribeToSavedLocations(setSavedLocations);
    return unsub;
  }, []);

  const goNext = () => {
    if (step === 1 && !category) { showToast('Choose a category first'); return; }
    if (step === 2 && !description.trim()) { showToast('Describe what you need done'); return; }
    if (step === 4 && (!address.trim() || !coords)) { showToast('Attach your current location or choose a saved location with a map location'); return; }
    setStep((s) => Math.min(s + 1, TOTAL_STEPS));
  };
  const goBack = () => {
    if (step === 1) { navigation.goBack(); return; }
    setStep((s) => s - 1);
  };

  // Without this, Android's hardware back button uses React Navigation's
  // default behavior and exits the whole wizard from any step, silently
  // discarding everything typed so far - a real trust-eroding failure for
  // a multi-step form. This re-registers whenever `step` changes so the
  // listener always closes over the current step, not a stale one.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      goBack();
      return true;
    });
    return () => sub.remove();
  }, [step]);

  const pickPhotos = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { showToast('Photo library permission denied'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.7, allowsMultipleSelection: true,
    });
    if (!result.canceled) {
      setPhotos((prev) => [...prev, ...result.assets.map((a) => ({ uri: a.uri }))].slice(0, 5));
    }
  };
  const removePhoto = (uri) => setPhotos((prev) => prev.filter((p) => p.uri !== uri));

  const attachLocation = async () => {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') { showToast('Location permission denied - you can still type your address manually'); return; }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest });
      setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      const readableAddress = await reverseGeocode(pos.coords.latitude, pos.coords.longitude);
      if (readableAddress) setAddress(readableAddress);
      showToast('Location attached ✓');
    } catch {
      showToast('Could not get your location - you can still type it manually');
    } finally {
      setLocating(false);
    }
  };

  const submit = async () => {
    if (!category || !description.trim() || !address.trim() || !coords) {
      showToast('Please complete the required service details and location.');
      return;
    }
    setSubmitting(true);
    const photoPaths = [];
    let request = null;
    try {
      request = await submitServiceRequest(category, description.trim(), address.trim(), coords.lat, coords.lng, {
        photoPaths: [], preferredDate, preferredTime, budget: budget ? parseFloat(budget) : null,
      });
      for (let i = 0; i < photos.length; i++) {
        setUploadProgress({ current: i + 1, total: photos.length });
        const path = await uploadRequestPhoto(photos[i].uri, request.id);
        photoPaths.push(path);
      }
      setUploadProgress(null);
      if (photoPaths.length) await attachRequestPhotos(request.id, photoPaths);
      await publishServiceRequest(request.id);
      showToast('Request posted ✓ Eligible providers within 2 km will be notified');
      navigation.navigate('MyRequests');
    } catch (err) {
      if (photoPaths.length) {
        try { await deleteRequestPhotos(photoPaths); } catch { /* cleanup is best effort */ }
      }
      try { if (request?.id) await discardServiceRequest(request.id); } catch { /* cleanup is best effort */ }
      showToast(err.message || 'Could not post this request');
    } finally {
      setSubmitting(false);
      setUploadProgress(null);
    }
  };

  const categoryLabel = SERVICE_CATEGORIES.find((c) => c.key === category)?.label;
  const dateLabel = DATE_OPTIONS.find((d) => d.value === preferredDate)?.label;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={goBack} accessibilityLabel="Go back" accessibilityRole="button"><ChevronLeft /></TouchableOpacity>
        <Text style={styles.title}>Post a Request</Text>
        <Text style={styles.stepIndicator}>{step}/{TOTAL_STEPS}</Text>
      </View>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${(step / TOTAL_STEPS) * 100}%` }]} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 100 }}>
        {step === 1 && (
          <>
            <Text style={styles.stepTitle}>What kind of help do you need?</Text>
            <View style={styles.catGrid}>
              {SERVICE_CATEGORIES.map((c) => (
                <TouchableOpacity key={c.key} style={[styles.catChip, category === c.key && styles.catChipOn]} onPress={() => setCategory(c.key)}>
                  <Text style={[styles.catChipText, category === c.key && styles.catChipTextOn]}>{c.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </>
        )}

        {step === 2 && (
          <>
            <Text style={styles.stepTitle}>Describe the job</Text>
            <TextInput
              style={styles.textArea}
              multiline
              numberOfLines={5}
              placeholder="e.g. Kitchen tap has been leaking for two days, needs a plumber this week"
              value={description}
              onChangeText={setDescription}
            />
          </>
        )}

        {step === 3 && (
          <>
            <Text style={styles.stepTitle}>Add photos (optional)</Text>
            <Text style={styles.stepSub}>Up to 5 photos help providers understand the job before quoting.</Text>
            <View style={styles.photoGrid}>
              {photos.map((p) => (
                <View key={p.uri} style={styles.photoThumbWrap}>
                  <Image source={{ uri: p.uri }} style={styles.photoThumb} />
                  <TouchableOpacity style={styles.photoRemove} onPress={() => removePhoto(p.uri)}>
                    <Text style={styles.photoRemoveText}>✕</Text>
                  </TouchableOpacity>
                </View>
              ))}
              {photos.length < 5 && (
                <TouchableOpacity style={styles.photoAddBtn} onPress={pickPhotos}>
                  <Text style={styles.photoAddBtnText}>+ Add</Text>
                </TouchableOpacity>
              )}
            </View>
          </>
        )}

        {step === 4 && (
          <>
            <Text style={styles.stepTitle}>Where is this job?</Text>
            {savedLocations.length > 0 && (
              <>
                <Text style={styles.stepSub}>Saved locations</Text>
                <View style={styles.catGrid}>
                  {savedLocations.map((loc) => (
                    <TouchableOpacity
                      key={loc.id}
                      style={styles.catChip}
                      onPress={() => { setAddress(loc.address); setCoords(loc.lat != null ? { lat: loc.lat, lng: loc.lng } : null); }}
                    >
                      <Text style={styles.catChipText}>{loc.label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}
            <TextInput
              style={styles.input}
              placeholder="Flat/House no., street, area"
              value={address}
              onChangeText={setAddress}
            />
            <TouchableOpacity style={styles.locBtn} onPress={attachLocation} disabled={locating}>
              {locating ? <ActivityIndicator size="small" color={colors.teal} /> : <Text style={styles.locBtnText}>📍 Use my current location</Text>}
            </TouchableOpacity>
          </>
        )}

        {step === 5 && (
          <>
            <Text style={styles.stepTitle}>When would you like this done?</Text>
            <Text style={styles.stepSub}>Preferred date</Text>
            <View style={styles.catGrid}>
              {DATE_OPTIONS.map((d) => (
                <TouchableOpacity key={d.value} style={[styles.catChip, preferredDate === d.value && styles.catChipOn]} onPress={() => setPreferredDate(d.value)}>
                  <Text style={[styles.catChipText, preferredDate === d.value && styles.catChipTextOn]}>{d.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={[styles.stepSub, { marginTop: 18 }]}>Preferred time</Text>
            <View style={{ gap: 8 }}>
              {TIME_SLOTS.map((t) => (
                <TouchableOpacity key={t} style={[styles.timeRow, preferredTime === t && styles.timeRowOn]} onPress={() => setPreferredTime(t)}>
                  <Text style={[styles.timeRowText, preferredTime === t && styles.timeRowTextOn]}>{t}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </>
        )}

        {step === 6 && (
          <>
            <Text style={styles.stepTitle}>Budget (optional)</Text>
            <Text style={styles.stepSub}>If you have a rough budget in mind, providers can tailor their quote. Leave blank if you'd rather just see what providers offer.</Text>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              placeholder="e.g. 1000"
              value={budget}
              onChangeText={setBudget}
            />
          </>
        )}

        {step === 7 && (
          <>
            <Text style={styles.stepTitle}>Review your request</Text>
            <View style={styles.reviewCard}>
              <Text style={styles.reviewLabel}>Category</Text>
              <Text style={styles.reviewValue}>{categoryLabel}</Text>
              <Text style={styles.reviewLabel}>Requirement</Text>
              <Text style={styles.reviewValue}>{description}</Text>
              {photos.length > 0 && (
                <>
                  <Text style={styles.reviewLabel}>Photos</Text>
                  <Text style={styles.reviewValue}>{photos.length} attached</Text>
                </>
              )}
              <Text style={styles.reviewLabel}>Location</Text>
              <Text style={styles.reviewValue}>{address}</Text>
              <Text style={styles.reviewLabel}>Preferred Date</Text>
              <Text style={styles.reviewValue}>{dateLabel}</Text>
              <Text style={styles.reviewLabel}>Preferred Time</Text>
              <Text style={styles.reviewValue}>{preferredTime || 'Not specified'}</Text>
              {!!budget && (
                <>
                  <Text style={styles.reviewLabel}>Budget</Text>
                  <Text style={styles.reviewValue}>₹{budget}</Text>
                </>
              )}
            </View>
          </>
        )}
      </ScrollView>

      <View style={styles.footer}>
        {step < TOTAL_STEPS ? (
          <TouchableOpacity style={styles.nextBtn} onPress={goNext}>
            <Text style={styles.nextBtnText}>Continue</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.nextBtn} onPress={submit} disabled={submitting}>
            <Text style={styles.nextBtnText}>
              {uploadProgress ? `Uploading ${uploadProgress.current} of ${uploadProgress.total}...` : submitting ? 'Posting...' : 'Submit Request'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 18, paddingTop: 50, backgroundColor: colors.white },
  title: { fontFamily: fonts.display, fontSize: 16, color: colors.black },
  stepIndicator: { fontSize: 12, fontWeight: '700', color: colors.grey },
  progressTrack: { height: 3, backgroundColor: colors.border },
  progressFill: { height: 3, backgroundColor: colors.teal },
  stepTitle: { fontFamily: fonts.display, fontSize: 17, color: colors.black, marginBottom: 6 },
  stepSub: { fontSize: 12.5, color: colors.grey, lineHeight: 18, marginBottom: 14 },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 6 },
  catChip: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.border },
  catChipOn: { backgroundColor: colors.black, borderColor: colors.black },
  catChipText: { fontSize: 12.5, fontWeight: '700', color: colors.black },
  catChipTextOn: { color: '#fff' },
  textArea: { borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.white, borderRadius: 14, padding: 14, fontSize: 14, minHeight: 120, textAlignVertical: 'top' },
  input: { borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.white, borderRadius: 14, padding: 14, fontSize: 14, marginBottom: 10 },
  locBtn: { alignSelf: 'flex-start' },
  locBtnText: { fontSize: 13, fontWeight: '700', color: colors.teal },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  photoThumbWrap: { position: 'relative' },
  photoThumb: { width: 84, height: 84, borderRadius: 14 },
  photoRemove: { position: 'absolute', top: -6, right: -6, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.black, justifyContent: 'center', alignItems: 'center' },
  photoRemoveText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  photoAddBtn: { width: 84, height: 84, borderRadius: 14, borderWidth: 1.5, borderColor: colors.border, borderStyle: 'dashed', justifyContent: 'center', alignItems: 'center' },
  photoAddBtnText: { fontSize: 11.5, fontWeight: '700', color: colors.grey },
  timeRow: { borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.white, borderRadius: 12, padding: 13 },
  timeRowOn: { backgroundColor: colors.black, borderColor: colors.black },
  timeRowText: { fontSize: 13, fontWeight: '600', color: colors.black },
  timeRowTextOn: { color: '#fff' },
  reviewCard: { backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.border, borderRadius: 16, padding: 16 },
  reviewLabel: { fontSize: 10, fontWeight: '700', color: colors.grey, textTransform: 'uppercase', marginTop: 12 },
  reviewValue: { fontSize: 13.5, color: colors.black, marginTop: 3, lineHeight: 19 },
  footer: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: 16, backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.border },
  nextBtn: { backgroundColor: colors.teal, borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  nextBtnText: { fontFamily: fonts.display, fontWeight: '700', fontSize: 14.5, color: colors.black },
});
