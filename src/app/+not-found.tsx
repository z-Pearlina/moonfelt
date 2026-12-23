import { Redirect } from 'expo-router';

/** Any link that leads nowhere simply opens the app. */
export default function NotFound() {
  return <Redirect href="/" />;
}
