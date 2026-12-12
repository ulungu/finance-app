import 'react-native';

declare module 'react-native' {
  /** react-native-web also passes `hovered` to a Pressable's style/children callback (mouse over it); never set on a phone. */
  interface PressableStateCallbackType {
    readonly hovered?: boolean;
  }
}
