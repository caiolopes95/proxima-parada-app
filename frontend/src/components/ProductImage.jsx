import { productImage } from '../catalog/presentation.js';
export function ProductImage({ path, name, ...props }) {
  return <img key={path || 'placeholder'} src={productImage(path)} alt={`Imagem ilustrativa de ${name}`}
    onError={event => {
      if (!event.currentTarget.dataset.fallback) {
        event.currentTarget.dataset.fallback = 'true'; event.currentTarget.src = '/product-placeholder.svg';
      }
    }} {...props} />;
}
