import { NavigationContainer } from '@react-navigation/native';
import { createDrawerNavigator } from '@react-navigation/drawer';
import { Ionicons } from '@expo/vector-icons';

import { CalendarScreen } from '../screens/CalendarScreen';
import { ChatScreen } from '../screens/ChatScreen';
import { DashboardScreen } from '../screens/DashboardScreen';
import { FinanceScreen } from '../screens/FinanceScreen';
import { GoalsScreen } from '../screens/GoalsScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { colors } from '../theme/colors';

export type RootDrawerParamList = {
  Dashboard: undefined;
  Chat: undefined;
  Calendar: undefined;
  Finance: undefined;
  Goals: undefined;
  Settings: undefined;
};

const Drawer = createDrawerNavigator<RootDrawerParamList>();

const drawerIcons: Record<keyof RootDrawerParamList, keyof typeof Ionicons.glyphMap> = {
  Dashboard: 'grid-outline',
  Chat: 'chatbubble-ellipses-outline',
  Calendar: 'calendar-outline',
  Finance: 'wallet-outline',
  Goals: 'flag-outline',
  Settings: 'settings-outline',
};

export function AppNavigator() {
  return (
    <NavigationContainer>
      <Drawer.Navigator
        initialRouteName="Chat"
        screenOptions={({ route }) => ({
          headerTitleAlign: 'left',
          headerTintColor: colors.text,
          headerStyle: { backgroundColor: colors.surface },
          drawerActiveTintColor: colors.primary,
          drawerInactiveTintColor: colors.mutedText,
          drawerActiveBackgroundColor: colors.primarySoft,
          drawerLabelStyle: { fontSize: 15, marginLeft: -14 },
          drawerIcon: ({ color, size }) => (
            <Ionicons name={drawerIcons[route.name]} size={size} color={color} />
          ),
        })}
      >
        <Drawer.Screen name="Dashboard" component={DashboardScreen} />
        <Drawer.Screen name="Chat" component={ChatScreen} />
        <Drawer.Screen name="Calendar" component={CalendarScreen} />
        <Drawer.Screen name="Finance" component={FinanceScreen} />
        <Drawer.Screen name="Goals" component={GoalsScreen} />
        <Drawer.Screen name="Settings" component={SettingsScreen} />
      </Drawer.Navigator>
    </NavigationContainer>
  );
}
