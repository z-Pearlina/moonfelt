import { Redirect } from 'expo-router';

import { useStore } from '@/lib/store';

export default function Index() {
  const hasHome = useStore((s) => !!s.home);
  return <Redirect href={hasHome ? '/home' : '/welcome'} />;
}
