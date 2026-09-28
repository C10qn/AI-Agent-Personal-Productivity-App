import type { PropsWithChildren } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { ScrollViewProps } from 'react-native';

import { colors } from '../theme/colors';

type ScreenContainerProps = PropsWithChildren<{
  refreshControl?: ScrollViewProps['refreshControl'];
  scroll?: boolean;
}>;

export function ScreenContainer({ children, refreshControl, scroll = true }: ScreenContainerProps) {
  if (scroll) {
    return (
      <ScrollView contentContainerStyle={styles.content} refreshControl={refreshControl}>
        {children}
      </ScrollView>
    );
  }

  return <View style={styles.content}>{children}</View>;
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    padding: 20,
    backgroundColor: colors.background,
  },
});
