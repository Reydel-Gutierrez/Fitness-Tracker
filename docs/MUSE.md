# Connect Muse

The app has a built-in connector (an MCP server) at `/mcp`. Meta's Muse, or any
other assistant that supports MCP over streamable HTTP, can use it with a key.

| It can read | It can add | It can't |
| --- | --- | --- |
| Weekly reports and progress | Meals | Edit or delete an entry |
| Any day's log, goals and targets | Weight and measurements | Replace a weekly check-in |
| Workouts and exercises | Weekly check-ins, finished workouts | Export data or change settings |

What Muse reads is sent to Meta.

## 1. Give the connector a public address

Muse runs in Meta's cloud, so it can't reach `localhost` or a home network
address. Publish `/mcp` and nothing else. The rest of the app allows anyone who
can open it to register, and does not limit sign-in attempts.

With a Cloudflare Tunnel on the machine that runs the app:

```yaml
ingress:
  - hostname: fitness.example.com
    path: ^/mcp$
    service: http://localhost:8080
  - service: http_status:404
```

For a tunnel managed in the Cloudflare dashboard, set the same path on the
published application route.

Check it from outside the home network, for example a phone on mobile data:

- `https://fitness.example.com/mcp` says "Missing or invalid connector key".
- `https://fitness.example.com/` does **not** open the app.

Don't put Cloudflare Access in front of `/mcp`. Muse can't pass its sign-in page.

## 2. Create a key

In the app, open Settings, find Muse, and choose **Create a key**. Copy it right
away, because it is shown once. This also saves your browser's time zone, so
that entries without a date land on your day and not the server's.

## 3. Add it in Muse

Send Muse this message with your address:

> Create a custom connector named Fitness Tracker. It is a remote MCP server using
> streamable HTTP at https://fitness.example.com/mcp. It uses a bearer token. Ask
> me for the token with your secure credential prompt, then call get_overview to
> test it.

Enter the key only in the secure prompt, not in the chat. Then try "log 2 eggs
for breakfast, 140 calories" and check that it appears under Nutrition.

These steps follow third-party guides, and Muse changes often. The connector has
been tested with the official MCP client, not with Muse itself.

## Turn it off

Choose **Turn off** next to the key in Settings. It stops working immediately.
Entries that Muse added stay in the app.
