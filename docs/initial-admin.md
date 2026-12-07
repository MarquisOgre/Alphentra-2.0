# Initial administrator identity

The project owner has designated **alphentra.ai@gmail.com** as the initial Alphentra 2.0 administrator account.

## Provisioning rule

This email is the intended bootstrap identity, not a client-side authorization rule.

1. The person signs up or signs in through Supabase Auth using this exact email.
2. Verify the account exists in Supabase Auth and obtain its immutable user UUID.
3. Grant the platform administrator role to that UUID through a reviewed, trusted administrative provisioning process.
4. Record the grant in the role/audit system.
5. Enforce admin permissions in PostgreSQL RLS and trusted Edge Functions. The frontend route and email address alone never grant access.

Do not place an admin password, secret key, service-role key or other credential in this repository.

If this email is changed later, update the bootstrap procedure through an audited role change; do not silently grant admin privileges to anyone who can edit their profile email.
