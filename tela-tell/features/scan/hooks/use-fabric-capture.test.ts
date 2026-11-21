import * as ImagePicker from 'expo-image-picker';

import { useFabricCapture } from '@/features/scan/hooks/use-fabric-capture';
import { cropUriToCenteredGuideAspect } from '@/features/scan/lib/crop-to-guide';

jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
}));
jest.mock('@/components/ui/alert-dialog', () => ({ showAlert: jest.fn() }));
jest.mock('@/features/scan/lib/crop-to-guide', () => ({
  GUIDE_ASPECT: 1,
  cropUriToCenteredGuideAspect: jest.fn(),
}));

it('keeps the selected Gallery image unchanged for preview and downstream preprocessing', async () => {
  (ImagePicker.requestMediaLibraryPermissionsAsync as jest.Mock).mockResolvedValue({ granted: true });
  (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'gallery-original.jpg' }],
  });

  const { captureFromGallery } = useFabricCapture();
  await expect(captureFromGallery()).resolves.toBe('gallery-original.jpg');
  expect(cropUriToCenteredGuideAspect).not.toHaveBeenCalled();
});
