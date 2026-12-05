import type { NativeStackScreenProps } from '@react-navigation/native-stack';

export type SignupStackParamList = {
  Language: undefined;
  Phone: undefined;
  Otp: undefined;
  Pin: undefined;
  Contacts: undefined;
  Permissions: undefined;
};

export type AppStackParamList = {
  Home: undefined;
  Report: undefined;
  ReportSubmitted: { caseCode: string; reportId: string; referralToken?: string; wantsHelp: boolean };
  CheckCase: { caseCode?: string } | undefined;
  ServicesMap:
    | { reportId?: string; caseCode?: string; reportToken?: string; focusServiceId?: string }
    | undefined;
  HelpGuide: undefined;
  Rights: undefined;
  AskLawyer: { question?: string; aiAnswer?: string } | undefined;
  CheckQuestion: { code?: string } | undefined;
  SosSettings: undefined;
  VoiceEnroll: undefined;
};

export type SignupScreenProps<T extends keyof SignupStackParamList> = NativeStackScreenProps<
  SignupStackParamList,
  T
>;
export type AppScreenProps<T extends keyof AppStackParamList> = NativeStackScreenProps<
  AppStackParamList,
  T
>;
