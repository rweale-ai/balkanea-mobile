import { Tabs } from 'expo-router'
import { View, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { Colors, Shadows, Spacing } from '../../constants/theme'
import { useLang } from '../../lib/i18n'

export default function TabLayout() {
  // Android draws edge-to-edge (SDK 56): without the bottom inset the tab bar
  // sits under the system navigation bar (tester feedback, Xiaomi, 2026-12-11).
  // Same on iOS for the home indicator.
  const insets = useSafeAreaInsets()
  const { t } = useLang()
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: Colors.primary,
        tabBarInactiveTintColor: Colors.textLight,
        tabBarLabelStyle: styles.label,
        tabBarStyle: [styles.tabBar, { height: 64 + insets.bottom, paddingBottom: Spacing.sm + insets.bottom }],
        tabBarHideOnKeyboard: true,
        tabBarItemStyle: styles.tabItem,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t.tabs.search,
          tabBarIcon: ({ color, focused }) => (
            <View style={styles.iconWrap}>
              <Ionicons name={focused ? 'search' : 'search-outline'} size={22} color={color} />
              {focused && <View style={styles.dot} />}
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: t.tabs.explore,
          tabBarIcon: ({ color, focused }) => (
            <View style={styles.iconWrap}>
              <Ionicons name={focused ? 'compass' : 'compass-outline'} size={22} color={color} />
              {focused && <View style={styles.dot} />}
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="trips"
        options={{
          title: t.tabs.myBookings,
          tabBarIcon: ({ color, focused }) => (
            <View style={styles.iconWrap}>
              <Ionicons name={focused ? 'briefcase' : 'briefcase-outline'} size={22} color={color} />
              {focused && <View style={styles.dot} />}
            </View>
          ),
        }}
      />
    </Tabs>
  )
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderTopWidth: 0,
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.sm,
    height: 64,
    ...Shadows.sm,
  },
  tabItem: {
    paddingTop: 2,
  },
  label: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 2,
  },
  iconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 28,
  },
  dot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.primary,
    marginTop: 3,
  },
})
