import type { Item } from "../api/inventory.ts";
import { Link } from "react-router-dom";

// Shared by the item list and the low-stock page. Rows link to the item detail.
export default function ItemTable({ items }: { items: Item[] }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th scope="col">SKU</th>
            <th scope="col">Name</th>
            <th scope="col">Category</th>
            <th scope="col" className="num">
              Price
            </th>
            <th scope="col" className="num">
              Stock
            </th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <td>
                <Link to={`/items/${item.id}`} className="sku">
                  {item.sku}
                </Link>
              </td>
              <td>{item.name}</td>
              <td>{item.category_name}</td>
              <td className="num">{item.price}</td>
              <td className="num">{item.stock}</td>
              <td>
                {item.is_low_stock && <span className="badge badge-low">Low stock</span>}
                {!item.is_active && <span className="badge">Inactive</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
