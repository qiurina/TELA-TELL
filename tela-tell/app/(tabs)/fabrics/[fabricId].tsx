import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { NotFoundFallback } from '@/components/ui/not-found-fallback';

import { FiberProfileContent } from '@/features/fabrics/components/fiber-profile-content';
import { BrandColors } from '@/constants/brand';
import { getFiberProfile, getFiberSlug, resolveFiberFromSlug } from '@/data/fabrics/fiber-profiles';

export default function FiberProfileScreen() {
  const { fabricId } = useLocalSearchParams<{ fabricId: string | string[] }>();
  const router = useRouter();
  const slug = Array.isArray(fabricId) ? fabricId[0] : fabricId;
  const fabric = slug ? resolveFiberFromSlug(slug) : null;

  if (!fabric) {
    return (
      <NotFoundFallback message="Fiber not found." />
    );
  }

  const profile = getFiberProfile(fabric);

  return (
    <View style={styles.root}>
      <FiberProfileContent
        key={fabric}
        profile={profile}
        onBack={() => router.back()}
        onSelectSimilarFabric={(target) => router.push(`/fabrics/${getFiberSlug(target)}` as Href)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: BrandColors.white,
  },
});
