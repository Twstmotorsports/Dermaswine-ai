import React from 'react';
import { Tabs } from 'expo-router';
import AppHeader from '../../components/AppHeader';
import { BottomTabBar } from '../../components/ui';

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <BottomTabBar {...props} />}
      screenOptions={{
        header: () => <AppHeader />,
        headerShown: true,
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="farms" options={{ title: 'Farm' }} />
      <Tabs.Screen name="detect" options={{ title: 'Scan' }} />
      <Tabs.Screen name="history" options={{ title: 'History' }} />
      <Tabs.Screen name="more" options={{ title: 'More' }} />
    </Tabs>
  );
}
