# Connect Muse

The app has a built-in connector (an MCP server) at `/mcp`. Meta's Muse, or any
other assistant that supports MCP over streamable HTTP, can use it with a key.

| Area | What it can do |
| --- | --- |
| Planned workouts | See, create, change, move, cancel and complete a workout on a date |
| Weekly program and library | See and change the weekdays, and add, change or delete library workouts |
| Logs | Read, add, correct and delete meals, measurements, check-ins and workouts |
| Goals and targets | Read, add, change and delete goals, and change the nutrition target |
| Settings | Primary goal, check-in day, units and time zone |
| Exercises | Search the library and add custom exercises |

It can't export data, manage keys, or see or change your email and password.

A workout planned for a date shows on Today and in the calendar, ready to start.
The weekly program stays the same, so moving or cancelling one Monday does not
affect the next. If a date already has a workout, Muse is told to ask you whether
to replace it or do both.

Deleting is permanent. Muse is told to get your yes first, but the app can't check
that it did, so keep backups. What Muse reads is sent to Meta.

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

These steps follow third-party guides, and Muse changes often. After an
update that adds tools, ask Muse to refresh the connector's tool list. The key
stays the same.

## Turn it off

Choose **Turn off** next to the key in Settings. It stops working immediately.
What Muse added or changed stays in the app.
