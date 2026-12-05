import { Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./auth/AuthContext.tsx";
import ProtectedRoute from "./auth/ProtectedRoute.tsx";
import Layout from "./components/Layout.tsx";
import CategoriesPage from "./pages/CategoriesPage.jsx";
import ItemDetailPage from "./pages/ItemDetailPage.jsx";
import ItemEditPage from "./pages/ItemEditPage.jsx";
import ItemNewPage from "./pages/ItemNewPage.jsx";
import ItemsPage from "./pages/ItemsPage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import LowStockPage from "./pages/LowStockPage.jsx";
import SuppliersPage from "./pages/SuppliersPage.jsx";

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<Layout />}>
            <Route index element={<Navigate to="/items" replace />} />
            <Route path="items" element={<ItemsPage />} />
            <Route path="items/new" element={<ItemNewPage />} />
            <Route path="items/:id" element={<ItemDetailPage />} />
            <Route path="items/:id/edit" element={<ItemEditPage />} />
            <Route path="low-stock" element={<LowStockPage />} />
            <Route path="categories" element={<CategoriesPage />} />
            <Route path="suppliers" element={<SuppliersPage />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/items" replace />} />
      </Routes>
    </AuthProvider>
  );
}
