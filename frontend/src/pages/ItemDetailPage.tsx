import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getItem, listMovements, type Item, type MovementPage } from "../api/inventory.ts";
import { useAuth } from "../auth/AuthContext.tsx";
import EmptyState from "../components/EmptyState.tsx";
import ErrorMessage, { toDisplayable } from "../components/ErrorMessage.tsx";
import Loading from "../components/Loading.tsx";
import MovementForm from "../components/MovementForm.tsx";
import Pagination from "../components/Pagination.tsx";
import useApi, { type UseApiResult } from "../hooks/useApi.ts";

function ItemSummary({ item, canEdit }: { item: Item; canEdit: boolean }) {
  return (
    <section>
      <header className="page-header">
        <h1>{item.name}</h1>
        {canEdit && (
          <Link className="button" to={`/items/${item.id}/edit`}>
            Edit
          </Link>
        )}
      </header>
      <dl className="item-summary">
        <div>
          <dt>SKU</dt>
          <dd className="sku">{item.sku}</dd>
        </div>
        <div>
          <dt>Category</dt>
          <dd>{item.category_name}</dd>
        </div>
        <div>
          <dt>Price</dt>
          <dd>{item.price}</dd>
        </div>
        <div>
          <dt>Stock</dt>
          <dd>{item.stock}</dd>
        </div>
        <div>
          <dt>Reorder level</dt>
          <dd>{item.reorder_level}</dd>
        </div>
        <div>
          <dt>Low stock</dt>
          <dd>{item.is_low_stock ? "Yes" : "No"}</dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd>{item.is_active ? "Active" : "Inactive"}</dd>
        </div>
      </dl>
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
  return (
    <>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">When</th>
              <th scope="col">Kind</th>
              <th scope="col" className="num">
                Change
              </th>
              <th scope="col" className="num">
                Balance
              </th>
              <th scope="col">Supplier</th>
              <th scope="col">Note</th>
              <th scope="col">By</th>
            </tr>
          </thead>
          <tbody>
            {ledger.data.results.map((movement) => (
              <tr key={movement.id}>
                <td>{new Date(movement.created_at).toLocaleString()}</td>
                <td>{movement.kind}</td>
                <td className="num">{movement.quantity_change}</td>
                <td className="num">{movement.balance_after}</td>
                <td>{movement.supplier_name ?? ""}</td>
                <td>{movement.note}</td>
                <td>{movement.created_by}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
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
    <div>
      <p className="page-back">
        <Link to="/items">Back to items</Link>
      </p>
      {summary}
      {user?.can_record_movement && <MovementForm itemId={id} onRecorded={handleRecorded} />}
      <h2>Ledger</h2>
      <Ledger ledger={ledger} page={ledgerPage} onPageChange={setLedgerPage} />
    </div>
  );
}
