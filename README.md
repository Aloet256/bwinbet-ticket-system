# Bwinbet Ticket System

A responsive support operations dashboard that saves tickets directly to Supabase.

## Dashboard features

- Live overview metrics and seven-day activity charts
- Dedicated ticket creation and database workspaces
- Search and filtering by status and department
- Full ticket detail drawer and CSV export
- Responsive sidebar navigation for desktop and mobile
- Live database connection status and refresh controls
- Permanent department sequences such as `OP-01`, `OP-02`, and `IT-01`
- Password-protected deletion with a separate deleted-ticket audit archive
- Automatic permanent cleanup of deleted tickets after a 24-hour recovery window
- Password-protected immediate clearing of the deleted-ticket archive
- Password-protected ticket closing with mandatory resolution details and an automatic `closed_at` timestamp

## Supabase setup

1. Open your Supabase project and run the complete `supabase-setup.sql` file in the SQL Editor. It is safe to rerun when upgrading an existing installation.
2. In **Project Settings > API**, copy the project URL and the anon/publishable key.
3. Paste those two values into `config.js`. Never use the `service_role` key in browser code.
4. Serve this folder from a local/web server and open `index.html`.

The default table name is `tickets`. The included SQL permits anonymous inserts and reads because this is currently a public static application. For confidential ticket data, add Supabase Authentication and change the read policy to authenticated staff only before public deployment.
