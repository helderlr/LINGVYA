import Link from "next/link";

import { CreateUserForm } from "@/components/admin/user-forms";

export default function NewAdminUserPage() {
  return (
    <div className="space-y-6">
      <Link href="/admin/utilizadores" className="text-sm text-primary">
        ← Utilizadores
      </Link>
      <h1 className="font-serif text-4xl tracking-tight">Criar utilizador</h1>
      <CreateUserForm />
    </div>
  );
}
