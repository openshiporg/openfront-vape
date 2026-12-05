import { mergeSchemas } from "@graphql-tools/schema";
import type { GraphQLSchema } from 'graphql'
import redirectToInit from "./redirectToInit";
import activeCart from "./activeCart";
import markPickupPaid from './markPickupPaid';
import completePickupHandover from './completePickupHandover';
import updateActiveCart from "./updateActiveCart";
import updateActiveCartLineItem from "./updateActiveCartLineItem";
import updateActiveUser from "./updateActiveUser";
import updateActiveUserPassword from "./updateActiveUserPassword";
import updateActiveUserAddress from "./updateActiveUserAddress";
import createActiveUserAddress from "./createActiveUserAddress";
import deleteActiveUserAddress from "./deleteActiveUserAddress";
import addDiscountToActiveCart from './addDiscountToActiveCart';
import removeDiscountFromActiveCart from './removeDiscountFromActiveCart';
import { addGiftCardToActiveCart, removeGiftCardFromActiveCart } from './activeCartGiftCards';
import refundOrderPayment from './refundOrderPayment';
import createActiveCartPaymentSessions from './createActiveCartPaymentSessions';
import createActiveCart from './createActiveCart';
import setActiveCartPaymentSession from './setActiveCartPaymentSession';
import completeActiveCart from './completeActiveCart';
import addActiveCartShippingMethod from './addActiveCartShippingMethod';
import submitActiveCartAgeCheck from './submitActiveCartAgeCheck';
import setActiveCartPickupTime from './setActiveCartPickupTime';
import activeCartShippingOptions from '../queries/activeCartShippingOptions';
import activeCartPaymentProviders from '../queries/activeCartPaymentProviders';
import activeCartRegion from '../queries/activeCartRegion';
import initiatePaymentSession from './initiatePaymentSession';
import authorizeCardPaymentSession from './authorizeCardPaymentSession';
import handlePaymentProviderWebhook from './handlePaymentProviderWebhook';
import getCustomerOrder from "./getCustomerOrder";
import getCustomerOrders from "./getCustomerOrders";
import getAnalytics from './getAnalytics';
import importInventory from './importInventory';
import adjustInventory from './adjustInventory';
import getRatesForOrder from './getRatesForOrder';
import validateShippingAddress from './validateShippingAddress';
import trackShipment from './trackShipment';
import cancelShippingLabel from './cancelShippingLabel';
import createProviderShippingLabel from './createProviderShippingLabel';
import createOrderFulfillment from './createOrderFulfillment';
import cancelOrderFulfillment from './cancelOrderFulfillment';
import transitionOrderStatus from './transitionOrderStatus';
import regenerateCustomerToken from './regenerateCustomerToken';
import getCustomerAccount from './getCustomerAccount';
import getCustomerAccounts from './getCustomerAccounts';
import createInvoiceFromLineItems from './createInvoiceFromLineItems';
import getInvoicePaymentSessions from './getInvoicePaymentSessions';
import getUnpaidLineItemsByRegion from './getUnpaidLineItemsByRegion';
import createInvoicePaymentSessions from './createInvoicePaymentSessions';
import completeInvoicePayment from './completeInvoicePayment';
import initiateInvoicePaymentSession from './initiateInvoicePaymentSession';
import setInvoicePaymentSession from './setInvoicePaymentSession';
import activeInvoice from './activeInvoice';
import getCustomerPaidInvoices from './getCustomerPaidInvoices';
import getProductsSortedByPrice from '../queries/getProductsSortedByPrice';
import processReturnRefund from './processReturnRefund';
import retryWebhookDeliveries from './retryWebhookDeliveries';
import registerWebhookEndpoint from './registerWebhookEndpoint';
import getFinanceClose from '../queries/getFinanceClose';
import regulatedCommerceReadiness from '../queries/regulatedCommerceReadiness';
import stopRegulatedCommerce from './stopRegulatedCommerce';
import exportComplianceInventory from './exportComplianceInventory';
import { assertCommerceReleaseEnabled } from '../../regulated-commerce/core/release-gate';
import evaluateActiveCartCompliance from '../queries/evaluateActiveCartCompliance';
import { generateComplianceReport, recordComplianceReportSubmission } from './complianceReports';
import {
  getMyPrivacyData,
  requestPrivacyAction,
  updatePrivacyPreferences,
} from './privacy';

import { controlledAddressResolvers } from "../security/address-command";
import { controlledNativeMutations } from "../security/native-command-bridge";
import { controlledBusinessRequestResolvers } from "../security/business-request-command";
import { controlledCartResolvers } from "../security/cart-command";

const graphql = String.raw;
const releaseGuard = (resolver: any) => async (root: any, args: any, context: any, info: any) => {
  await assertCommerceReleaseEnabled(context);
  return resolver(root, args, context, info);
};

export const extendGraphqlSchema = (schema: GraphQLSchema) =>
  mergeSchemas({
    schemas: [schema],
    typeDefs: graphql`
      input CartCodeInput {
        code: String!
      }

      type Query {
        redirectToInit: Boolean
        activeCart(cartId: ID!): JSON
        activeCartShippingOptions(cartId: ID!): [ShippingOption!]
        activeCartPaymentProviders(regionId: ID!, cartId: ID): [PaymentProvider!]
        activeCartRegion(countryCode: String!): Region
        getCustomerOrder(orderId: ID!, secretKey: String): JSON
        getCustomerOrders(limit: Int, offset: Int): JSON
        getCustomerAccount(accountId: ID!): JSON
        getCustomerAccounts(limit: Int, offset: Int): JSON
        getUnpaidLineItemsByRegion(accountId: ID!): UnpaidLineItemsByRegionResult!
        getInvoicePaymentSessions(invoiceId: ID!): [PaymentSession!]!
        getAnalytics(timeframe: String): JSON
        activeInvoice(invoiceId: ID!): JSON
        getCustomerPaidInvoices(limit: Int, offset: Int): JSON
        getFinanceClose(start: String!, end: String!): JSON!
        getMyPrivacyData: JSON!
        regulatedCommerceReadiness: JSON!
        evaluateActiveCartCompliance(cartId: ID!, purpose: String, paymentProviderId: ID): JSON!
        getProductsSortedByPrice(
          countryCode: String!
          limit: Int!
          offset: Int!
          priceOrder: String!
          collectionId: ID
          categoryId: ID
        ): ProductsSortedByPriceResult!
      }

      type ProductsSortedByPriceResult {
        products: [Product!]!
        count: Int!
      }

      type ShippingRate {
        id: ID!
        provider: String!
        service: String!
        carrier: String!
        price: String!
        estimatedDays: String!
      }

      type ProviderShippingLabel {
        id: ID!
        status: String!
        trackingNumber: String
        trackingUrl: String
        labelUrl: String
        data: JSON
      }

      type PackageDimensions {
        length: Float!
        width: Float!
        height: Float!
        weight: Float!
        unit: String!
        weightUnit: String!
      }

      input DimensionsInput {
        length: Float!
        width: Float!
        height: Float!
        weight: Float!
        unit: String!
        weightUnit: String!
      }

      input LineItemInput {
        lineItemId: ID!
        quantity: Int!
      }

      type AddressValidationResult {
        isValid: Boolean!
        normalizedAddress: JSON
        errors: [String!]
      }

      type TrackingEvent {
        status: String!
        location: String
        timestamp: String!
        message: String
      }

      type ShipmentTrackingResult {
        status: String!
        estimatedDeliveryDate: String
        trackingEvents: [TrackingEvent!]!
      }

      type LabelCancellationResult {
        success: Boolean!
        refundStatus: String
        error: String
      }

      input UserUpdateProfileInput {
        email: String
        name: String
        phone: String
        billingAddress: String
        password: String
        onboardingStatus: String
      }

      type WebhookResult {
        success: Boolean!
        message: String
        statusCode: Int
        error: String
      }


      type CustomerTokenResult {
        success: Boolean!
        token: String
      }

      input PaymentInput {
        paymentMethod: String!
        paymentMethodId: String
        orderId: String
        data: JSON
      }

      type PaymentResult {
        success: Boolean!
        invoice: Invoice
        payment: Payment
        message: String
        error: String
      }

      type InvoiceCreationResult {
        success: Boolean!
        invoiceId: ID
        message: String
        error: String
      }

      type RegionLineItems {
        region: JSON!
        lineItems: [JSON!]!
        totalAmount: Int!
        formattedTotalAmount: String!
        itemCount: Int!
      }

      type UnpaidLineItemsByRegionResult {
        success: Boolean!
        regions: [RegionLineItems!]!
        totalRegions: Int!
        totalUnpaidItems: Int!
        message: String
      }

      type InvoicePaymentResult {
        id: ID!
        status: String!
        success: Boolean!
        message: String!
        error: String
      }

      type Mutation {
        updateActiveUser(data: UserUpdateProfileInput!): User
        createActiveCart(regionId: ID!): JSON!
        markPickupPaid(orderId: ID!): Order
        completePickupHandover(orderId: ID!, idChecked: Boolean!, idType: String): Order
        updateActiveCart(cartId: ID!, data: CartUpdateInput, code: String): Cart
        updateActiveCartLineItem(cartId: ID!, lineId: ID!, quantity: Int!): Cart
        updateActiveUserPassword(
          oldPassword: String!
          newPassword: String!
          confirmPassword: String!
        ): User
        updateActiveUserAddress(where: AddressWhereUniqueInput!, data: AddressUpdateInput!): User
        createActiveUserAddress(data: AddressCreateInput!): User
        deleteActiveUserAddress(where: AddressWhereUniqueInput!): Address
        addDiscountToActiveCart(cartId: ID!, code: String!): Cart
        removeDiscountFromActiveCart(cartId: ID!, code: String!): Cart
        addGiftCardToActiveCart(cartId: ID!, code: String!): Cart
        removeGiftCardFromActiveCart(cartId: ID!, code: String!): Cart
        createActiveCartPaymentSessions(cartId: ID!): Cart
        setActiveCartPaymentSession(cartId: ID!, providerId: ID!): Cart
        completeActiveCart(cartId: ID!, paymentSessionId: ID): JSON
        addActiveCartShippingMethod(cartId: ID!, shippingMethodId: ID!): Cart
        submitActiveCartAgeCheck(cartId: ID!, dateOfBirth: String!, idNameMatchesShipping: Boolean!): JSON!
        setActiveCartPickupTime(cartId: ID!, pickupAt: String): JSON!
        initiatePaymentSession(
          cartId: ID!
          paymentProviderId: String!
        ): PaymentSession
        authorizeCardPaymentSession(cartId: ID!, sessionId: ID!, opaqueData: JSON!): JSON!
        handlePaymentProviderWebhook(providerId: ID!, event: JSON!, headers: JSON!): WebhookResult!
        importInventory: Boolean
        adjustInventory(variantId: ID!, delta: Int!, reason: String!, note: String): ProductVariant
        getRatesForOrder(orderId: ID!, providerId: ID!, dimensions: DimensionsInput): [ShippingRate!]!
        validateShippingAddress(providerId: ID!, address: JSON!): AddressValidationResult!
        trackShipment(providerId: ID!, trackingNumber: String!): ShipmentTrackingResult!
        cancelShippingLabel(providerId: ID!, labelId: ID!): LabelCancellationResult!
        createProviderShippingLabel(
          orderId: ID!
          providerId: ID!
          rateId: String!
          dimensions: DimensionsInput
          lineItems: [LineItemInput!]
          idempotencyKey: String!
        ): ProviderShippingLabel
        createOrderFulfillment(
          orderId: ID!
          lineItems: [LineItemInput!]!
          trackingNumber: String
          carrier: String
          noNotification: Boolean
          idempotencyKey: String!
        ): Fulfillment!
        cancelOrderFulfillment(fulfillmentId: ID!, reason: String!): Fulfillment!
        transitionOrderStatus(orderId: ID!, status: String!, reason: String!): Order!
        regenerateCustomerToken: CustomerTokenResult!
        createInvoiceFromLineItems(accountId: ID!, regionId: ID!, lineItemIds: [ID!]!, dueDate: String): InvoiceCreationResult!
        createInvoicePaymentSessions(invoiceId: ID!): Invoice!
        initiateInvoicePaymentSession(invoiceId: ID!, paymentProviderId: String!): PaymentSession
        setInvoicePaymentSession(invoiceId: ID!, providerId: ID!): Invoice
        completeInvoicePayment(paymentSessionId: ID!): InvoicePaymentResult!
        processReturnRefund(returnId: ID!, paymentId: ID!, idempotencyKey: String!): Refund
        refundOrderPayment(orderId: ID!, paymentId: ID!, amount: Int!, reason: String!, idempotencyKey: String!): Refund
        stopRegulatedCommerce(profileId: ID!, reason: String!): JSON!
        exportComplianceInventory(profileId: ID!): JSON!
        generateComplianceReport(reportType: String!, jurisdictionId: ID!, merchantProfileId: ID!, periodStartsAt: String!, periodEndsAt: String!): ComplianceReportRun
        recordComplianceReportSubmission(reportId: ID!, filingReceiptReference: String!, status: String): ComplianceReportRun
        retryWebhookDeliveries(limit: Int): Int!
        registerWebhookEndpoint(
          registrationKey: String!
          url: String!
          events: [String!]!
          secret: String!
          requiredScope: String
        ): WebhookEndpoint!
        updatePrivacyPreferences(preferences: JSON!): JSON!
        requestPrivacyAction(action: String!, details: String): Notification
      }
    `,
    resolvers: {
      Query: {
        redirectToInit,
        activeCart,
        activeCartShippingOptions,
        activeCartPaymentProviders,
        activeCartRegion,
        getCustomerOrder,
        getCustomerOrders,
        getCustomerAccount,
        getCustomerAccounts,
        getUnpaidLineItemsByRegion,
        getInvoicePaymentSessions,
        getAnalytics,
        activeInvoice,
        getCustomerPaidInvoices,
        getFinanceClose,
        getMyPrivacyData,
        regulatedCommerceReadiness,
        evaluateActiveCartCompliance,
        getProductsSortedByPrice,
      },
      Mutation: {
        ...controlledNativeMutations(schema, controlledAddressResolvers),
        ...controlledNativeMutations(schema, controlledCartResolvers),
        ...controlledNativeMutations(schema, controlledBusinessRequestResolvers),
        updateActiveUserPassword,
        createActiveCart,
        markPickupPaid,
        completePickupHandover,
        updateActiveCart,
        updateActiveCartLineItem,
        updateActiveUser,
        createActiveUserAddress,
        updateActiveUserAddress,
        deleteActiveUserAddress,
        addDiscountToActiveCart,
        removeDiscountFromActiveCart,
        addGiftCardToActiveCart,
        removeGiftCardFromActiveCart,
        createActiveCartPaymentSessions: releaseGuard(createActiveCartPaymentSessions),
        setActiveCartPaymentSession: releaseGuard(setActiveCartPaymentSession),
        completeActiveCart,
        addActiveCartShippingMethod,
        submitActiveCartAgeCheck,
        setActiveCartPickupTime,
        initiatePaymentSession: releaseGuard(initiatePaymentSession),
        authorizeCardPaymentSession: releaseGuard(authorizeCardPaymentSession),
        handlePaymentProviderWebhook,
        importInventory,
        adjustInventory,
        getRatesForOrder,
        validateShippingAddress,
        trackShipment,
        cancelShippingLabel,
        createProviderShippingLabel,
        createOrderFulfillment,
        cancelOrderFulfillment,
        transitionOrderStatus,
        regenerateCustomerToken,
        createInvoiceFromLineItems,
        createInvoicePaymentSessions,
        initiateInvoicePaymentSession,
        setInvoicePaymentSession,
        completeInvoicePayment,
        processReturnRefund,
        refundOrderPayment,
        stopRegulatedCommerce,
        exportComplianceInventory,
        generateComplianceReport,
        recordComplianceReportSubmission,
        retryWebhookDeliveries,
        registerWebhookEndpoint,
        updatePrivacyPreferences,
        requestPrivacyAction,
      }
    },
  });
