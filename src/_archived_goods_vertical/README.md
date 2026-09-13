# Archived: Goods Merchant Vertical

Removed from the active app on [date of this change] because Goods was never
live (customers only ever saw a "coming soon" lock screen), and the
provider_type branching logic this required ("is this merchant a Goods
store or a Services provider?") was the root cause of a real, repeating bug:
any moment where a merchant's own record hadn't loaded yet, several screens
defaulted to the Goods branch instead of correctly waiting - most visibly,
the bottom navigation bar itself would flip to Goods-style tabs for a
Services provider.

Rather than keep patching that branching logic screen by screen, the whole
Goods-merchant vertical was pulled out of the active app. Services is the
only live vertical now, so there's nothing left to branch on - the bug
class this caused cannot happen anymore, because there's no wrong branch
to fall into.

## What's in here

`screens/` contains the 8 screens exactly as they were, unmodified:
- `MerchantHomeScreen.js` - the Goods merchant's own dashboard
- `InventoryScreen.js` - product/stock management
- `SalesScreen.js` - point-of-sale / billing
- `OverviewScreen.js` - financial overview (sales/expenses summary) - found and archived after the initial catalog, since it also depended on the removed merchantSales/merchantExpenses state
- `SetupStoreScreen.js` - initial store setup wizard
- `CatalogScreen.js` - starter catalog picker during setup
- `StoreProfileScreen.js` - store-facing profile/QR/payment settings
- `MerchantOrdersScreen.js` - incoming Goods order management

## What was removed from the active app, and where it used to live

**`src/navigation/AppNavigator.js`** - the imports and `<Stack.Screen>`
entries for: `MerchantHome`, `SetupStore`, `Sales`, `Inventory`, `Catalog`,
`MerchantOrders`, `StoreProfile`.

**`src/state/AppState.js`** - removed entirely:
- State: `merchantInventory`, `merchantSales`, `merchantExpenses`,
  `merchantOrders`, `merchantDataError`, `retryMerchantDataKey`,
  `retryMerchantData`
- The `useEffect` that subscribed to inventory/sales/expenses/orders,
  gated on `myStore?.providerType !== 'service'` (this exact check was the
  bug - see below)
- Actions: `recordSale`, `addExpense`, `addInventoryItem`,
  `updateInventoryItem`, `deleteInventoryItem`, `toggleStoreExclusivity`,
  `placeOrder`, `updateOrderStatus`

The underlying Supabase functions these actions called
(`fx.recordSale`, `fx.addInventoryItem`, etc.) were left untouched in
`src/supabase/data.js` - they're harmless sitting unused, and keeping them
means reconnecting this vertical later doesn't require rewriting the data
layer, just the UI/state layer above it.

**`src/screens/profile/ProfileScreen.js`** - removed the "Exclusivity
Status" Goods-only section, and simplified the bottom-nav picker to always
resolve to `ServiceProviderBottomNav` for any merchant (previously it fell
back to `MerchantBottomNav` whenever `myStore` wasn't loaded yet - the
actual bug).

**`src/screens/auth/SplashScreen.js`, `LoginScreen.js`,
`ForcePasswordScreen.js`** - removed the `provider_type === 'service' ? X
: Y` ternaries that chose between Services and Goods setup/home screens;
these now always route to the Services path.

**`src/screens/community/CommunityScreen.js`** - simplified
`isServiceProvider` to just check `currentMode === 'merchant'`, since every
merchant is a Services provider now.

## How to bring this back later

1. Restore the 7 screens from `screens/` back into `src/screens/merchant/`
2. Re-add their imports and `<Stack.Screen>` entries in `AppNavigator.js`
3. Re-add the removed state, effect, and actions to `AppState.js` (copy
   from this file's git history, or from wherever this archive itself is
   kept, before it was deleted)
4. This time, fix the branching properly instead of restoring the original
   bug: any check that decides "Goods vs Services" must require the
   merchant record to be positively confirmed loaded first (`if (!myStore)
   return <loading state>`) rather than defaulting to Goods whenever
   Services can't be confirmed yet. Every place that branched on
   `providerType` before had this same flaw.
