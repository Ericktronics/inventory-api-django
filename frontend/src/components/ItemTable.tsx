import type { Item } from "../api/inventory.ts";
import { Link } from "react-router-dom";
import { Badge } from "./ui/badge.tsx";
import { Card } from "./ui/card.tsx";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table.tsx";

// Shared by the item list and the low-stock page. Rows link to the item detail.
export default function ItemTable({ items }: { items: Item[] }) {
  return (
    <Card className="gap-0 overflow-hidden py-0">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">SKU</TableHead>
            <TableHead scope="col">Name</TableHead>
            <TableHead scope="col" className="hidden md:table-cell">
              Category
            </TableHead>
            <TableHead scope="col" className="hidden text-right md:table-cell">
              Price
            </TableHead>
            <TableHead scope="col" className="text-right">
              Stock
            </TableHead>
            <TableHead scope="col">Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => (
            <TableRow key={item.id}>
              <TableCell>
                <Link
                  to={`/items/${item.id}`}
                  className="font-mono font-medium text-primary underline-offset-4 hover:underline"
                >
                  {item.sku}
                </Link>
              </TableCell>
              <TableCell className="whitespace-normal">{item.name}</TableCell>
              <TableCell className="hidden md:table-cell">{item.category_name}</TableCell>
              <TableCell className="hidden text-right tabular-nums md:table-cell">
                {item.price}
              </TableCell>
              <TableCell className="text-right tabular-nums">{item.stock}</TableCell>
              <TableCell>
                <div className="flex flex-wrap gap-1">
                  {item.is_low_stock && <Badge variant="destructive">Low stock</Badge>}
                  {!item.is_active && <Badge variant="secondary">Inactive</Badge>}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}
