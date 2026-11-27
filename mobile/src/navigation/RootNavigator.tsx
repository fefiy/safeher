import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAppStore } from '../store/useAppStore';
import type { AppStackParamList, SignupStackParamList } from './types';
import { LanguageScreen } from '../screens/signup/LanguageScreen';
import { PhoneScreen } from '../screens/signup/PhoneScreen';
import { OtpScreen } from '../screens/signup/OtpScreen';
import { PinScreen } from '../screens/signup/PinScreen';
import { ContactsScreen } from '../screens/signup/ContactsScreen';
import { PermissionsScreen } from '../screens/signup/PermissionsScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { ReportScreen } from '../screens/ReportScreen';
import { ReportSubmittedScreen } from '../screens/ReportSubmittedScreen';
import { CheckCaseScreen } from '../screens/CheckCaseScreen';
import { ServicesMapScreen } from '../screens/ServicesMapScreen';
import { HelpGuideScreen } from '../screens/HelpGuideScreen';
import { SosSettingsScreen } from '../screens/SosSettingsScreen';
import { VoiceEnrollScreen } from '../screens/VoiceEnrollScreen';

const SignupStack = createNativeStackNavigator<SignupStackParamList>();
const AppStack = createNativeStackNavigator<AppStackParamList>();

const screenOptions = { headerShown: false, animation: 'fade' as const };

function SignupNavigator() {
  return (
    <SignupStack.Navigator screenOptions={screenOptions}>
      <SignupStack.Screen name="Language" component={LanguageScreen} />
      <SignupStack.Screen name="Phone" component={PhoneScreen} />
      <SignupStack.Screen name="Otp" component={OtpScreen} />
      <SignupStack.Screen name="Pin" component={PinScreen} />
      <SignupStack.Screen name="Contacts" component={ContactsScreen} />
      <SignupStack.Screen name="Permissions" component={PermissionsScreen} />
    </SignupStack.Navigator>
  );
}

function AppNavigator() {
  return (
    <AppStack.Navigator screenOptions={screenOptions} initialRouteName="Home">
      <AppStack.Screen name="Home" component={HomeScreen} />
      <AppStack.Screen name="Report" component={ReportScreen} />
      <AppStack.Screen name="ReportSubmitted" component={ReportSubmittedScreen} />
      <AppStack.Screen name="CheckCase" component={CheckCaseScreen} />
      <AppStack.Screen name="ServicesMap" component={ServicesMapScreen} />
      <AppStack.Screen name="HelpGuide" component={HelpGuideScreen} />
      <AppStack.Screen name="SosSettings" component={SosSettingsScreen} />
      <AppStack.Screen name="VoiceEnroll" component={VoiceEnrollScreen} />
    </AppStack.Navigator>
  );
}

/** Signed-up users open straight on Home: no PIN, no splash. */
export function RootNavigator() {
  const signedUp = useAppStore((s) => s.session !== null);
  return signedUp ? <AppNavigator /> : <SignupNavigator />;
}
