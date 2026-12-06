"use server"
import { gql } from "graphql-request"
import { openfrontClient } from "../config"
import { cache } from "react"
import { ProductWhereClause } from "../../types/storefront"
import { searchWhere } from "../search-query"

// What a product card shows (name, photo, category, option facts, price). Every list query returns
// these, so a shelf of cards is one request instead of one per card.
const CARD_FIELDS = `
  id
  title
  handle
  thumbnail
  productCategories {
    id
    title
    handle
  }
  productOptions {
    id
    title
    productOptionValues {
      id
      value
    }
  }
  productVariants {
    id
    title
    allowBackorder
    prices(where: { region: { countries: { some: { iso2: { equals: $countryCode } } } } }) {
      id
      amount
      currency {
        code
      }
      calculatedPrice {
        calculatedAmount
        originalAmount
        currencyCode
      }
    }
  }
`

interface GetProductsListParams {
  pageParam?: number;
  queryParams: Record<string, any>;
  countryCode: string;
  sortBy?: Record<string, 'asc' | 'desc'>;
}

export const getProductsList = cache(async function ({
  pageParam = 0,
  queryParams,
  countryCode,
  sortBy = { createdAt: 'desc' }
}: GetProductsListParams): Promise<any> {
  const limit = queryParams?.limit || 12;
  const offset = pageParam * limit;

  const whereClause: ProductWhereClause = {
    productCollections: queryParams?.collectionId ? {
      some: { id: { equals: queryParams.collectionId } }
    } : undefined,
    productCategories: queryParams?.categoryId ? {
      some: { id: { equals: queryParams.categoryId } }
    } : undefined,
    isGiftcard: { equals: queryParams?.isGiftcard },
    productVariants: {
      some: {
        prices: {
          some: {
            region: {
              countries: { some: { iso2: { equals: countryCode } } }
            }
          }
        }
      }
    }
  }

  if (queryParams?.id?.length > 0) {
    whereClause.id = { in: queryParams.id }
  }

  const GET_PRODUCTS_QUERY = gql`
    query GetProducts(
      $limit: Int!
      $offset: Int!
      $where: ProductWhereInput!
      $orderBy: [ProductOrderByInput!]!
      $countryCode: String!
    ) {
      products(
        where: $where
        take: $limit
        skip: $offset
        orderBy: $orderBy
      ) {
        ${CARD_FIELDS}
      }
      productsCount(where: $where)
    }
  `;

  const data = await openfrontClient.request(GET_PRODUCTS_QUERY, {
    limit,
    offset,
    where: whereClause,
    orderBy: [sortBy],
    countryCode
  });

  return {
    response: {
      products: data.products,
      count: data.productsCount
    },
    nextPage: data.productsCount > offset + limit ? pageParam + 1 : null,
    queryParams,
  };
});

interface RetrievePricedProductByIdParams {
  id: string;
  regionId: string;
}

export const retrievePricedProductById = cache(async function ({
  id,
  regionId,
}: RetrievePricedProductByIdParams): Promise<any> {
  const RETRIEVE_PRICED_PRODUCT_BY_ID_QUERY = gql`
    query RetrievePricedProductById($id: ID!, $regionId: ID!) {
      product(where: { id: $id }) {
        id
        title
        handle
        thumbnail
        productCategories {
          id
          title
          handle
        }
        productOptions {
          id
          title
          productOptionValues {
            id
            value
          }
        }
        productVariants {
          id
          title
          allowBackorder
          prices(where: { region: { id: { equals: $regionId } } }) {
            id
            amount
            currency {
              code
            }
            calculatedPrice {
              calculatedAmount
              originalAmount
              currencyCode
              moneyAmountId
              variantId
              priceListId
              priceListType
            }
          }
        }
      }
    }
  `;

  return openfrontClient.request(RETRIEVE_PRICED_PRODUCT_BY_ID_QUERY, {
    id,
    regionId,
  });
});

// The full product record the product page reads: words, photos, options, variants and prices.
const PRODUCT_FIELDS = `
        id
        title
        handle
        thumbnail
        description {
          document
        }
        productCollections {
          id
          title
          handle
        }
        productCategories {
          id
          title
          handle
        }
        productImages(orderBy: { order: asc }) {
          id
          image {
            url
          }
          imagePath
        }
        productOptions {
          id
          title
          metadata
          productOptionValues {
            id
            value
          }
        }
        productVariants {
          id
          title
          sku
          inventoryQuantity
          allowBackorder
          metadata
          productOptionValues {
            id
            value
            productOption {
              id
            }
          }
          prices(where: { region: { id: { equals: $regionId } } }) {
            id
            amount
            currency {
              code
            }
            calculatedPrice {
              calculatedAmount
              originalAmount
              currencyCode
            }
          }
        }
        status
        metadata
`

interface GetProductByHandleParams {
  handle: string;
  regionId: string;
}

// React's cache() matches arguments by identity, so the shared read is keyed on the two plain
// values; the page title, the page and the buy box then share one request.
export async function getProductByHandle({ handle, regionId }: GetProductByHandleParams): Promise<any> {
  return productByHandle(handle, regionId)
}

const productByHandle = cache(async function (handle: string, regionId: string): Promise<any> {
  const GET_PRODUCT_BY_HANDLE_QUERY = gql`
    query GetProductByHandle($handle: String!, $regionId: ID!) {
      product(where: { handle: $handle }) {
        ${PRODUCT_FIELDS}
      }
    }
  `;

  return openfrontClient.request(GET_PRODUCT_BY_HANDLE_QUERY, {
    handle,
    regionId,
  });
});

// Every published product priced in this region, as full records, in one request. The home page
// lays itself out from this, and a product page finds its matching parts in it.
export async function getCatalog({ countryCode, regionId }: { countryCode: string; regionId: string }): Promise<any[]> {
  return catalog(countryCode, regionId)
}

const catalog = cache(async function (countryCode: string, regionId: string): Promise<any[]> {
  const GET_CATALOG_QUERY = gql`
    query GetCatalog($regionId: ID!, $where: ProductWhereInput!) {
      products(where: $where, take: 60, orderBy: [{ createdAt: asc }]) {
        ${PRODUCT_FIELDS}
      }
    }
  `;
  const data = await openfrontClient.request(GET_CATALOG_QUERY, {
    regionId,
    where: {
      productVariants: {
        some: { prices: { some: { region: { countries: { some: { iso2: { equals: countryCode } } } } } } },
      },
    },
  });
  return data.products || [];
});

export const retrievePricedProductByHandle = cache(async function ({
  handle,
  regionId,
}: GetProductByHandleParams): Promise<any> {
  const data = await getProductByHandle({ handle, regionId });
  return data;
});

interface GetProductsListWithSortParams {
  page?: number;
  queryParams: Record<string, any>;
  sortBy?: Record<string, 'asc' | 'desc'>;
  countryCode: string;
}

export const getProductsListWithSort = cache(async function ({
  page = 0,
  queryParams,
  sortBy = { createdAt: "desc" },
  countryCode,
}: GetProductsListWithSortParams) {
  const limit = queryParams?.limit || 12;
  const pageParam = Math.max(0, page - 1);

  const {
    response: { products, count },
  } = await getProductsList({
    pageParam,
    queryParams: {
      ...queryParams,
      limit,
      id: queryParams?.productsIds
    },
    sortBy,
    countryCode,
  });

  return {
    response: {
      products,
      count,
    },
    nextPage: count > (pageParam * limit) + limit ? page + 1 : null,
    queryParams,
  };
});

interface GetProductsListByPriceParams {
  page?: number;
  queryParams: Record<string, any>;
  priceOrder: 'asc' | 'desc';
  countryCode: string;
}

export const getProductsListByPrice = cache(async function ({
  page = 0,
  queryParams,
  priceOrder,
  countryCode,
}: GetProductsListByPriceParams) {
  const limit = queryParams?.limit || 12;
  const pageParam = Math.max(0, page - 1);
  const offset = pageParam * limit;

  const GET_PRODUCTS_SORTED_BY_PRICE_QUERY = gql`
    query GetProductsSortedByPrice(
      $countryCode: String!
      $limit: Int!
      $offset: Int!
      $priceOrder: String!
      $collectionId: ID
      $categoryId: ID
    ) {
      getProductsSortedByPrice(
        countryCode: $countryCode
        limit: $limit
        offset: $offset
        priceOrder: $priceOrder
        collectionId: $collectionId
        categoryId: $categoryId
      ) {
        products {
          ${CARD_FIELDS}
        }
        count
      }
    }
  `;

  const data = await openfrontClient.request(GET_PRODUCTS_SORTED_BY_PRICE_QUERY, {
    countryCode,
    limit,
    offset,
    priceOrder,
    collectionId: queryParams?.collectionId || null,
    categoryId: queryParams?.categoryId || null,
  });

  const result = data.getProductsSortedByPrice;

  return {
    response: {
      products: result.products,
      count: result.count,
    },
    nextPage: result.count > offset + limit ? page + 1 : null,
    queryParams,
  };
});

// Header search: published products in this country's region only (see lib/search-query).
export const searchProducts = cache(async function ({
  query,
  countryCode,
  limit = 24,
}: {
  query: string;
  countryCode: string;
  limit?: number;
}): Promise<{ products: any[]; count: number }> {
  const SEARCH_PRODUCTS_QUERY = gql`
    query SearchProducts($where: ProductWhereInput!, $limit: Int!, $countryCode: String!) {
      products(where: $where, take: $limit, orderBy: [{ title: asc }]) {
        ${CARD_FIELDS}
      }
      productsCount(where: $where)
    }
  `;
  const data = await openfrontClient.request(SEARCH_PRODUCTS_QUERY, {
    where: searchWhere(query, countryCode),
    limit,
    countryCode,
  });
  return { products: data.products || [], count: data.productsCount || 0 };
});
