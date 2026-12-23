import { Tabs } from 'expo-router';
import {
  BarChart3,
  Disc3,
  Flag,
  History,
  MapPin,
} from 'lucide-react-native';
import React from 'react';
import { Colors } from '../../src/theme/colors';
import { Fonts } from '../../src/theme/typography';

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: Colors.tabBar,
          borderTopColor: Colors.ink,
          borderTopWidth: 2,
          height: 72,
          paddingTop: 8,
          paddingBottom: 11,
        },
        tabBarActiveTintColor: Colors.accent,
        tabBarInactiveTintColor: Colors.textMuted,
        tabBarLabelStyle: {
          fontFamily: Fonts.monoBold,
          fontSize: 9,
          letterSpacing: 0.7,
          textTransform: 'uppercase',
          marginTop: 2,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Play',
          tabBarIcon: ({ color, size }) => <Flag size={size - 3} strokeWidth={2} color={color} />,
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: 'History',
          tabBarIcon: ({ color, size }) => <History size={size - 3} strokeWidth={2} color={color} />,
        }}
      />
      <Tabs.Screen
        name="stats"
        options={{
          title: 'Stats',
          tabBarIcon: ({ color, size }) => <BarChart3 size={size - 3} strokeWidth={2} color={color} />,
        }}
      />
      <Tabs.Screen
        name="bag"
        options={{
          title: 'Bag',
          tabBarIcon: ({ color, size }) => <Disc3 size={size - 3} strokeWidth={2} color={color} />,
        }}
      />
      <Tabs.Screen
        name="courses"
        options={{
          title: 'Courses',
          tabBarIcon: ({ color, size }) => <MapPin size={size - 3} strokeWidth={2} color={color} />,
        }}
      />
    </Tabs>
  );
}
