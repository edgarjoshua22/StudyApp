import { requireOptionalNativeModule } from 'expo';

// null where the voice engine is not built in (iOS, Expo Go).
export default requireOptionalNativeModule('KitVoice');
