import { useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { getItem, listMovements, type Item, type MovementPage } from "../api/inventory.ts";
import { useAuth } from "../auth/AuthContext.tsx";
import EmptyState from "../components/EmptyState.tsx";
import ErrorMessage, { toDisplayable } from "../components/ErrorMessage.tsx";
import Loading from "../components/Loading.tsx";
import MovementForm from "../components/MovementForm.tsx";
import Pagination from "../components/Pagination.tsx";
import { Badge } from "../components/ui/badge.tsx";
import { buttonVariants } from "../components/ui/button.tsx";
import { Card, CardContent } from "../components/ui/card.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui/table.tsx";
import useApi, { type UseApiResult } from "../hooks/useApi.ts";

function SummaryField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-base">{children}</dd>
    </div>
  );
}

function ItemSummary({ item, canEdit }: { item: Item; canEdit: boolean }) {
  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{item.name}</h1>
        {canEdit && (
          <Link
            // Base link rules are unlayered and would override the button colour and underline.
            className={buttonVariants({ variant: "outline" }) + " !text-foreground !no-underline"}
            to={`/items/${item.id}/edit`}
          >
            Edit
          </Link>
        )}
      </header>
      <Card>
        <CardContent>
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <SummaryField label="SKU">
              <span className="font-mono">{item.sku}</span>
            </SummaryField>
            <SummaryField label="Category">{item.category_name}</SummaryField>
            <SummaryField label="Price">{item.price}</SummaryField>
            <SummaryField label="Stock">{item.stock}</SummaryField>
            <SummaryField label="Reorder level">{item.reorder_level}</SummaryField>
            <SummaryField label="Low stock">
              <Badge variant={item.is_low_stock ? "destructive" : "secondary"}>
                {item.is_low_stock ? "Yes" : "No"}
              </Badge>
            </SummaryField>
            <SummaryField label="Status">
              <Badge variant={item.is_active ? "secondary" : "outline"}>
                {item.is_active ? "Active" : "Inactive"}
              </Badge>
            </SummaryField>
          </dl>
        </CardContent>
      </Card>
    </section>
  );
}

interface LedgerProps {
  ledger: UseApiResult<MovementPage>;
  page: number;
  onPageChange: (page: number) => void;
}

function Ledger({ ledger, page, onPageChange }: LedgerProps) {
  if (ledger.error) return <ErrorMessage error={toDisplayable(ledger.error)} />;
  if (!ledger.data) return <Loading label="Loading ledger…" />;
  if (ledger.data.results.length === 0) {
    return <EmptyState title="No stock movements yet." />;
  }
  const numeric = "text-right tabular-nums";
  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>When</TableHead>
            <TableHead>Kind</TableHead>
            <TableHead className={numeric}>Change</TableHead>
            <TableHead className={numeric}>Balance</TableHead>
            <TableHead>Supplier</TableHead>
            <TableHead>Note</TableHead>
            <TableHead>By</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {ledger.data.results.map((movement) => (
            <TableRow key={movement.id}>
              <TableCell>{new Date(movement.created_at).toLocaleString()}</TableCell>
              <TableCell>{movement.kind}</TableCell>
              <TableCell className={numeric}>{movement.quantity_change}</TableCell>
              <TableCell className={numeric}>{movement.balance_after}</TableCell>
              <TableCell>{movement.supplier_name ?? ""}</TableCell>
              <TableCell>{movement.note}</TableCell>
              <TableCell>{movement.created_by}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Pagination page={page} count={ledger.data.count} onPageChange={onPageChange} />
    </>
  );
}

export default function ItemDetailPage() {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const [ledgerPage, setLedgerPage] = useState(1);
  const item = useApi(() => getItem(id), [id]);
  const ledger = useApi(() => listMovements({ item: id, page: ledgerPage }), [id, ledgerPage]);

  // Stock lives on the item and history on the ledger, so both reload after a movement.
  function handleRecorded() {
    setLedgerPage(1);
    item.reload();
    ledger.reload();
  }

  let summary;
  if (item.data) summary = <ItemSummary item={item.data} canEdit={Boolean(user?.is_staff)} />;
  else if (item.error) summary = <ErrorMessage error={toDisplayable(item.error)} />;
  else summary = <Loading label="Loading item…" />;

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm">
        <Link className="text-primary underline-offset-4 hover:underline" to="/items">
          Back to items
        </Link>
      </p>
      {summary}
      {user?.can_record_movement && <MovementForm itemId={id} onRecorded={handleRecorded} />}
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">Ledger</h2>
        <Ledger ledger={ledger} page={ledgerPage} onPageChange={setLedgerPage} />
      </section>
    </div>
  );
}
