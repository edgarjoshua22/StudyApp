import AsyncStorage from '@react-native-async-storage/async-storage';

// The first-subject guide waits on the phone until it is used or skipped, so closing the
// app during the setup does not lose it. It belongs to one account: phones are shared.
const KEY = 'guide.firstSubject';

export const planFirstSubject = (userId) => AsyncStorage.setItem(KEY, userId).catch(() => {});
export const doneFirstSubject = () => AsyncStorage.removeItem(KEY).catch(() => {});
export const wantsFirstSubject = async (userId) =>
  (await AsyncStorage.getItem(KEY).catch(() => null)) === userId;
