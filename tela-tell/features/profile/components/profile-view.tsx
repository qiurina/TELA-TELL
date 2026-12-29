import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useState, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Bookmark,
  Calendar,
  CircleHelp,
  Database,
  Heart,
  Info,
  Sun,
  Trash2,
  TriangleAlert,
} from '@/components/ui/lucide-icons';
import { showAlert } from '@/components/ui/alert-dialog';
import { BrandColors } from '@/constants/brand';
import { ProfileSectionLabel } from '@/features/profile/components/profile-section-label';
import {
  ProfileGroupedCard,
  ProfilePreferenceRow,
} from '@/features/profile/components/profile-preference-row';
import {
  getOccasionDisplay,
  getPreferredFabricsDisplay,
  getSensitiveFabricsDisplay,
  getWeatherDisplay,
} from '@/features/profile/lib/profile-display';
import {
  formatBytes,
  getScanPhotoStorage,
  type ScanPhotoStorage,
} from '@/features/profile/lib/storage-usage';
import {
  getUserPreferencesSnapshot,
  hydrateUserPreferences,
  subscribeUserPreferences,
} from '@/features/profile/lib/user-preferences';

const PROFILE_ALLERGIES_HREF = '/fabric-allergies' as Href;
const PROFILE_PREFERRED_HREF = '/preferred-fabrics' as Href;
const PROFILE_WEATHER_HREF = '/weather' as Href;
const PROFILE_OCCASION_HREF = '/occasion' as Href;
const PROFILE_ABOUT_HREF = '/about' as Href;
const TUTORIAL_HREF = '/onboarding' as Href;
const PROFILE_FAVORITES_HREF = '/favorite-scans' as Href;
const PROFILE_DELETED_HREF = '/deleted-scans' as Href;
const PROFILE_DATA_HREF = '/data' as Href;

export function ProfileView() {
  const router = useRouter();
  const [photoStorage, setPhotoStorage] = useState<ScanPhotoStorage | null | undefined>(undefined);

  const prefs = useSyncExternalStore(
    subscribeUserPreferences,
    getUserPreferencesSnapshot,
    getUserPreferencesSnapshot,
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void hydrateUserPreferences().catch(() => {
        if (active) showAlert('Could not load preferences', 'Please try opening Settings again.');
      });
      void getScanPhotoStorage()
        .then((next) => { if (active) setPhotoStorage(next); })
        .catch(() => { if (active) setPhotoStorage(null); });
      return () => { active = false; };
    }, []),
  );

  const openNested = (href: Href) => {
    router.push(href);
  };

  const allergies = getSensitiveFabricsDisplay(prefs);
  const preferred = getPreferredFabricsDisplay(prefs);
  const weather = getWeatherDisplay(prefs);
  const occasion = getOccasionDisplay(prefs);

  return (
    <>
      <View style={styles.section}>
        <ProfileSectionLabel title="My preferences" />
        <ProfileGroupedCard>
          <ProfilePreferenceRow
            title="Fabric allergies"
            value={allergies}
            iconBg="#FEF2F2"
            icon={<TriangleAlert size={18} color="#DC2626" strokeWidth={2.25} />}
            onPress={() => openNested(PROFILE_ALLERGIES_HREF)}
          />
          <ProfilePreferenceRow
            title="Preferred fabrics"
            value={preferred}
            iconBg="#FDF2F8"
            icon={<Heart size={18} color="#DB2777" strokeWidth={2.25} />}
            onPress={() => openNested(PROFILE_PREFERRED_HREF)}
          />
          <ProfilePreferenceRow
            title="Weather"
            value={weather}
            iconBg="#FEF3C7"
            icon={<Sun size={18} color="#D97706" strokeWidth={2.25} />}
            onPress={() => openNested(PROFILE_WEATHER_HREF)}
          />
          <ProfilePreferenceRow
            title="Occasion"
            value={occasion}
            iconBg="#F3E8FF"
            icon={<Calendar size={18} color="#7C3AED" strokeWidth={2.25} />}
            onPress={() => openNested(PROFILE_OCCASION_HREF)}
            isLast
          />
        </ProfileGroupedCard>
      </View>

      <View style={styles.section}>
        <ProfileSectionLabel title="My scans" />
        <ProfileGroupedCard>
          <ProfilePreferenceRow
            title="Favorite scans"
            iconBg="#FEF9C3"
            icon={<Bookmark size={18} color="#CA8A04" strokeWidth={2.25} />}
            onPress={() => openNested(PROFILE_FAVORITES_HREF)}
          />
          <ProfilePreferenceRow
            title="Recently deleted"
            value="Restore within 30 days"
            iconBg="#F1F5F9"
            icon={<Trash2 size={18} color="#475569" strokeWidth={2.25} />}
            onPress={() => openNested(PROFILE_DELETED_HREF)}
            isLast
          />
        </ProfileGroupedCard>
      </View>

      <View style={styles.section}>
        <ProfileSectionLabel title="App settings" />
        <ProfileGroupedCard>
          <ProfilePreferenceRow
            title="Replay tutorial"
            iconBg="#E2F3F5"
            icon={<CircleHelp size={18} color={BrandColors.primaryDark} strokeWidth={2.25} />}
            onPress={() => openNested(TUTORIAL_HREF)}
          />
          <ProfilePreferenceRow
            title="About TELA-TELL"
            iconBg="#E6F6EE"
            icon={<Info size={18} color="#15803D" strokeWidth={2.25} />}
            onPress={() => openNested(PROFILE_ABOUT_HREF)}
          />
          <ProfilePreferenceRow
            title="Data"
            value={
              photoStorage === undefined
                ? 'Measuring...'
                : photoStorage === null
                  ? 'Backup and reset'
                  : `${formatBytes(photoStorage.bytes)} used`
            }
            iconBg="#EEF2FF"
            icon={<Database size={18} color="#4F46E5" strokeWidth={2.25} />}
            onPress={() => openNested(PROFILE_DATA_HREF)}
            isLast
          />
        </ProfileGroupedCard>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: 8,
  },
});
