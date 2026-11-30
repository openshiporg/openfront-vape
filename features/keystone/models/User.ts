import type { Lists } from '.keystone/types';
import { list, graphql, group } from '@keystone-6/core';
import { denyAll } from '@keystone-6/core/access';
import {
  json,
  password,
  select,
  text,
  relationship,
  checkbox,
  virtual,
  timestamp,
} from '@keystone-6/core/fields';
import { isSignedIn, permissions, rules } from '../access';
import { trackingFieldsFor } from './trackingFields';
import { retireReturningGuest } from '../security/guest-user';
import {
  canCreateUserRole,
  resolvePublicUserCreateData,
} from '../security/user-create';

const canManageUsers = ({ session }: { session?: { itemId?: string } }) => {
  if (!session?.itemId) {
    return false;
  }
  if (permissions.canManageUsers({ session })) {
    return true;
  }
  return { id: { equals: session.itemId } };
};

// Reading: people with the read-users permission see everyone; staff who work orders see the
// customers who placed orders (name, email, phone) so they know whose order it is.
const canReadUserRecords = ({ session }: { session?: { itemId?: string } }) => {
  if (!session?.itemId) return false;
  if (permissions.canManageUsers({ session }) || permissions.canReadUsers({ session })) return true;
  if (permissions.canReadOrders({ session }) || permissions.canManageOrders({ session })) {
    return { OR: [{ id: { equals: session.itemId } }, { orders: { some: {} } }] };
  }
  return { id: { equals: session.itemId } };
};

export const User = list<Lists.User.TypeInfo>({
  access: {
    operation: {
      create: () => true,
      query: isSignedIn,
      update: permissions.canManageUsers,
      delete: permissions.canManageUsers,
    },
    filter: {
      query: canReadUserRecords,
      update: canManageUsers,
    },
  },
  hooks: {
    resolveInput: ({ operation, inputData, resolvedData, context }) => {
      if (operation === 'create' && !permissions.canManageUsers({ session: context.session })) {
        return resolvePublicUserCreateData({ inputData, resolvedData });
      }
      return resolvedData;
    },
    // Runs only after resolveInput AND all field/list validation have passed, immediately before the
    // DB write. A returning guest frees the email held by their earlier guest record here, so a create
    // that then fails validation (short password, bad email, ...) never retires anyone. Registered
    // members (hasAccount true) and sign-ups without a cart/order are never touched.
    beforeOperation: async ({ operation, resolvedData, context }) => {
      if (operation === 'create' && !permissions.canManageUsers({ session: context.session })) {
        await retireReturningGuest(context.prisma, resolvedData.email);
      }
    },
  },
  ui: {
    // hide the backend UI from regular users
    hideCreate: (args) => !permissions.canManageUsers(args),
    hideDelete: (args) => !permissions.canManageUsers(args),
    // Staff without user management only ever see their own record (listed as a guest): no Users link.
    isHidden: (args) => !permissions.canManageUsers(args),
  },
  fields: {
    name: text({
      validation: { isRequired: true },
    }),
    email: text({ isIndexed: 'unique', validation: { isRequired: true } }),
    password: password({
      validation: {
        length: { min: 10, max: 1000 },
        isRequired: true,
        rejectCommon: true,
      },
    }),
    role: relationship({
      ref: 'Role.assignedTo',
      access: {
        create: canCreateUserRole,
        update: permissions.canManageUsers,
      },
      ui: {
        itemView: {
          fieldMode: (args) =>
            permissions.canManageUsers(args) ? 'edit' : 'read',
        },
      },
    }),

    apiKeys: relationship({ ref: 'ApiKey.user', many: true }),

    phone: text(),
    hasAccount: checkbox(),
    addresses: relationship({
      ref: 'Address.user',
      access: { create: denyAll, update: denyAll },
      many: true,
    }),
    orders: relationship({
      ref: 'Order.user',
      many: true,
    }),
    orderEvents: relationship({
      ref: 'OrderEvent.user',
      many: true,
    }),
    carts: relationship({
      ref: 'Cart.user',
      access: { create: denyAll, update: denyAll },
      many: true,
    }),
    customerGroups: relationship({
      ref: 'CustomerGroup.users',
      many: true,
    }),
    notifications: relationship({
      ref: 'Notification.user',
      many: true,
    }),
    payments: relationship({
      ref: 'Payment.user',
      many: true,
    }),
    batchJobs: relationship({
      ref: 'BatchJob.createdBy',
      many: true,
    }),
    team: relationship({
      ref: 'Team.members',
      many: false,
      // Team placement is a user-manager action, never self-service (sign-up included).
      access: { create: permissions.canManageUsers, update: permissions.canManageUsers },
    }),
    teamLead: relationship({
      ref: 'Team.leader',
      many: true,
      // Team placement is a user-manager action, never self-service (sign-up included).
      access: { create: permissions.canManageUsers, update: permissions.canManageUsers },
    }),
    userField: relationship({
      ref: 'UserField.user',
      many: false,
    }),
    onboardingStatus: select({
      options: [
        { label: 'Not Started', value: 'not_started' },
        { label: 'In Progress', value: 'in_progress' },
        { label: 'Completed', value: 'completed' },
        { label: 'Dismissed', value: 'dismissed' },
      ],
      defaultValue: 'not_started',
    }),

    // Account system fields
    accounts: relationship({
      ref: 'Account.user',
      many: true,
    }),
    webhookEndpoints: relationship({
      ref: 'WebhookEndpoint.user',
      many: true,
      ui: { displayMode: 'count' },
    }),
    invoices: relationship({
      ref: 'Invoice.user',
      many: true,
    }),
    businessAccountRequest: relationship({
      ref: 'BusinessAccountRequest.user', 
      many: false,
    }),
    customerToken: text({
      access: {
        read: () => false,
        create: () => false,
        update: () => false,
      },
      ui: {
        createView: { fieldMode: 'hidden' },
        itemView: { fieldMode: 'hidden' },
        listView: { fieldMode: 'hidden' },
      },
      db: {
        isNullable: true,
      },
    }),
    tokenGeneratedAt: timestamp(),
    ...group({
      label: 'Virtual Fields',
      description: 'Calculated fields for user display and cart status',
      fields: {
        firstName: virtual<Lists.User.TypeInfo>({
          field: graphql.field({
            type: graphql.String,
            resolve(item: Lists.User.Item) {
              if (!item.name) return '';

              // Split on spaces and get first part
              const parts = item.name.trim().split(/\s+/);
              return parts[0] || '';
            },
          }),
        }),
        lastName: virtual<Lists.User.TypeInfo>({
          field: graphql.field({
            type: graphql.String,
            resolve(item: Lists.User.Item) {
              if (!item.name) return '';

              // Preserve every remaining name component; never discard middle or
              // compound-family-name words when reconstructing the stored name.
              return item.name.trim().split(/\s+/).slice(1).join(' ');
            },
          }),
        }),
        activeCartId: virtual<Lists.User.TypeInfo>({
          field: graphql.field({
            type: graphql.String,
            async resolve(item: Lists.User.Item, args, context) {
              // Use sudo context to bypass access control for this check
              const sudoContext = context.sudo();

              // Find the most recently updated cart that is:
              // 1. Owned by this user
              // 2. Has no associated order
              // 3. Is of type 'default'
              const activeCarts = await sudoContext.query.Cart.findMany({
                where: {
                  user: { id: { equals: item.id } },
                  order: null,
                  type: { equals: 'default' },
                },
                orderBy: { updatedAt: 'desc' },
                take: 1,
                query: `
                  id
                  lineItems {
                    id
                  }
                `,
              });

              // Only return the cart ID if it has line items
              const cart = activeCarts[0];
              if (cart && cart.lineItems?.length > 0) {
                return cart.id;
              }

              return null;
            },
          }),
        }),
        billingAddress: virtual<Lists.User.TypeInfo>({
          field: (lists) =>
            graphql.field({
              type: lists.Address.types.output,
              async resolve(item: Lists.User.Item, args, context) {
                const address = await context.db.Address.findMany({
                  where: {
                    user: { id: { equals: item.id } },
                    isBilling: { equals: true },
                  },
                  take: 1,
                });

                if (!address.length) return null;

                return address[0];
              },
            }),
          ui: {
            query: `{
                firstName
                lastName
                company
                address1
                address2
                city
                province
                postalCode
                country {
                  id
                  iso2
                }
                phone
            }`,
          },
        }),
      },
    }),
    ...trackingFieldsFor<Lists.User.TypeInfo>(),
  },
});
