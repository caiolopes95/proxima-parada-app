import { ProductCard } from './ProductCard.jsx';
export function ProductGrid({ products, featured = false }) {
  return <div className={`product-grid${featured ? ' featured-grid' : ''}`}>
    {products.map(product => <ProductCard key={product.id} product={product} linkToCatalog={featured} />)}
  </div>;
}
