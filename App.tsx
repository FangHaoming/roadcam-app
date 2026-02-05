import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider } from './src/context/AppContext';
import { LiveProvider } from './src/context/LiveContext';
import RecordScreen from './src/screens/RecordScreen';
import LiveScreen from './src/screens/LiveScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import VideoListScreen from './src/screens/VideoListScreen';

const Tab = createBottomTabNavigator();

function TabIcon({ label, focused }: { label: string; focused: boolean }) {
  return (
    <Text style={[styles.tabIcon, focused && styles.tabIconFocused]}>{label}</Text>
  );
}

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AppProvider>
          <LiveProvider>
            <NavigationContainer>
              <StatusBar style="light" />
              <Tab.Navigator
                detachInactiveScreens={false}
                screenOptions={{
                  headerStyle: { backgroundColor: '#1a1a1a' },
                  headerTintColor: '#fff',
                  tabBarStyle: { backgroundColor: '#1a1a1a', borderTopColor: '#333' },
                  tabBarActiveTintColor: '#64b5f6',
                  tabBarInactiveTintColor: '#666',
                }}
              >
                <Tab.Screen
                  name="Record"
                  component={RecordScreen}
                  options={{
                    title: '录制',
                    headerShown: false,
                    tabBarIcon: ({ focused }) => <TabIcon label="📷" focused={focused} />,
                  }}
                />
                <Tab.Screen
                  name="Videos"
                  component={VideoListScreen}
                  options={{
                    title: '视频列表',
                    tabBarLabel: '列表',
                    tabBarIcon: ({ focused }) => <TabIcon label="📋" focused={focused} />,
                  }}
                />
                <Tab.Screen
                  name="Live"
                  component={LiveScreen}
                  options={{
                    title: '远程直播',
                    tabBarLabel: '直播',
                    tabBarIcon: ({ focused }) => <TabIcon label="📡" focused={focused} />,
                  }}
                />
                <Tab.Screen
                  name="Settings"
                  component={SettingsScreen}
                  options={{
                    title: '设置',
                    tabBarIcon: ({ focused }) => <TabIcon label="⚙️" focused={focused} />,
                  }}
                />
              </Tab.Navigator>
            </NavigationContainer>
          </LiveProvider>
        </AppProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  tabIcon: { fontSize: 20, opacity: 0.7 },
  tabIconFocused: { opacity: 1 },
});
