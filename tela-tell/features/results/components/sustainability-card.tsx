import { Text } from 'react-native';

import { CardLink } from '@/components/ui/card-link';
import { Leaf } from '@/components/ui/lucide-icons';
import { StatusCard } from '@/components/ui/status-card';
import { Type } from '@/constants/typography';
import { ECO_GUIDE } from '@/data/fabrics/eco-guide';
import type { SupportedFabric } from '@/data/fabrics/fabrics';

export function SustainabilityCard({ fiber, onEcoTips }: { fiber: SupportedFabric; onEcoTips: () => void }) {
  const subject = fiber === 'Spandex' ? 'clothes with spandex' : fiber.toLowerCase();

  return (
    <StatusCard
      icon={Leaf}
      tone="good"
      title={`Eco tips for ${subject}`}
      gradientColors={['#F1FBF5', '#FFFFFF']}
      borderColor="#D5EDE0">
      <Text style={Type.body}>{ECO_GUIDE[fiber].reuse}</Text>
      <CardLink label="See all eco tips" onPress={onEcoTips} />
    </StatusCard>
  );
}
