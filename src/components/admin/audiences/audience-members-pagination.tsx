"use client";

import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";

export function AudienceMembersPagination({
  page,
  pageCount,
  disabled,
  onPageChange,
}: {
  page: number;
  pageCount: number;
  disabled?: boolean;
  onPageChange: (page: number) => void;
}) {
  if (pageCount <= 1) return null;

  return (
    <Pagination className="justify-end">
      <PaginationContent>
        <PaginationItem>
          <PaginationPrevious
            disabled={disabled || page <= 1}
            onClick={() => onPageChange(page - 1)}
          />
        </PaginationItem>
        <PaginationItem>
          <span className="px-2 text-sm tabular-nums text-[var(--grokbott-text-secondary)]">
            Página {page} de {pageCount}
          </span>
        </PaginationItem>
        <PaginationItem>
          <PaginationNext
            disabled={disabled || page >= pageCount}
            onClick={() => onPageChange(page + 1)}
          />
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}