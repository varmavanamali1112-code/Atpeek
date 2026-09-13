import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import LoginScreen from '../screens/auth/LoginScreen';
import SplashScreen from '../screens/auth/SplashScreen';
import WelcomeScreen from '../screens/auth/WelcomeScreen';
import LocationScreen from '../screens/auth/LocationScreen';
import ForcePasswordScreen from '../screens/auth/ForcePasswordScreen';
import OtpScreen from '../screens/auth/OtpScreen';
import EnterNameScreen from '../screens/auth/EnterNameScreen';

import DiscoverScreen from '../screens/customer/DiscoverScreen';
import StoreDetailScreen from '../screens/customer/StoreDetailScreen';
import CheckoutScreen from '../screens/customer/CheckoutScreen';
import CustomerOrdersScreen from '../screens/customer/CustomerOrdersScreen';
import PostRequestScreen from '../screens/customer/PostRequestScreen';
import MyRequestsScreen from '../screens/customer/MyRequestsScreen';
import ProviderListScreen from '../screens/customer/ProviderListScreen';
import ProviderProfileScreen from '../screens/customer/ProviderProfileScreen';
import CompareQuotesScreen from '../screens/customer/CompareQuotesScreen';
import SavedLocationsScreen from '../screens/customer/SavedLocationsScreen';
import NotificationsScreen from '../screens/customer/NotificationsScreen';
import HelpSupportScreen from '../screens/customer/HelpSupportScreen';
import SettingsScreen from '../screens/customer/SettingsScreen';

import CommunityScreen from '../screens/community/CommunityScreen';
import ProfileScreen from '../screens/profile/ProfileScreen';

import ServiceProviderHomeScreen from '../screens/merchant/ServiceProviderHomeScreen';
import ServiceProviderOrdersScreen from '../screens/merchant/ServiceProviderOrdersScreen';
import ServiceBusinessScreen from '../screens/merchant/ServiceBusinessScreen';
import MyServicesScreen from '../screens/merchant/MyServicesScreen';
import EditProviderProfileScreen from '../screens/merchant/EditProviderProfileScreen';
import SetupServicesScreen from '../screens/merchant/SetupServicesScreen';

const Stack = createNativeStackNavigator();

export default function AppNavigator() {
  return (
    <NavigationContainer>
      <Stack.Navigator
        initialRouteName="Splash"
        screenOptions={{ headerShown: false, animation: 'slide_from_right' }}
      >
        {/* Auth */}
        <Stack.Screen name="Splash" component={SplashScreen} />
        <Stack.Screen name="Welcome" component={WelcomeScreen} />
        <Stack.Screen name="Location" component={LocationScreen} />
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="ForcePassword" component={ForcePasswordScreen} />
        <Stack.Screen name="Otp" component={OtpScreen} />
        <Stack.Screen name="EnterName" component={EnterNameScreen} />

        {/* Customer */}
        <Stack.Screen name="Discover" component={DiscoverScreen} />
        <Stack.Screen name="StoreDetail" component={StoreDetailScreen} />
        <Stack.Screen name="Checkout" component={CheckoutScreen} />
        <Stack.Screen name="CustomerOrders" component={CustomerOrdersScreen} />
        <Stack.Screen name="PostRequest" component={PostRequestScreen} />
        <Stack.Screen name="MyRequests" component={MyRequestsScreen} />
        <Stack.Screen name="ProviderList" component={ProviderListScreen} />
        <Stack.Screen name="ProviderProfile" component={ProviderProfileScreen} />
        <Stack.Screen name="CompareQuotes" component={CompareQuotesScreen} />
        <Stack.Screen name="SavedLocations" component={SavedLocationsScreen} />
        <Stack.Screen name="Notifications" component={NotificationsScreen} />
        <Stack.Screen name="HelpSupport" component={HelpSupportScreen} />
        <Stack.Screen name="Settings" component={SettingsScreen} />

        {/* Shared */}
        <Stack.Screen name="Community" component={CommunityScreen} />
        <Stack.Screen name="Profile" component={ProfileScreen} />

        {/* Merchant (Services only - Goods vertical archived, see src/_archived_goods_vertical) */}
        <Stack.Screen name="ServiceProviderHome" component={ServiceProviderHomeScreen} />
        <Stack.Screen name="ProviderOrders" component={ServiceProviderOrdersScreen} />
        <Stack.Screen name="ServiceBusiness" component={ServiceBusinessScreen} />
        <Stack.Screen name="MyServices" component={MyServicesScreen} />
        <Stack.Screen name="EditProviderProfile" component={EditProviderProfileScreen} />
        <Stack.Screen name="SetupServices" component={SetupServicesScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
