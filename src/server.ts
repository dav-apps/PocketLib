import "@dav-apps/ssr-angular/enable-lit-ssr.js"
import { APP_BASE_HREF } from "@angular/common"
import { REQUEST_LANGUAGE, RESPONSE_STATE } from "./app/misc/tokens"
import { CommonEngine, isMainModule } from "@angular/ssr/node"
import express from "express"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import AppServerModule from "./main.server"

const serverDistFolder = dirname(fileURLToPath(import.meta.url))
const browserDistFolder = resolve(serverDistFolder, "../browser")
const indexHtml = join(serverDistFolder, "index.server.html")

const app = express()
const allowedHosts = [
	"pocketlib.app",
	"www.pocketlib.app",
	"staging.pocketlib.app",
	"pocketlib.dav-apps.tech",
	"pocketlib-staging.164.37.119.126.sslip.io",
	"pocketlib.164.37.119.126.sslip.io",
	"localhost",
	"127.0.0.1",
	"[::1]"
]
const commonEngine = new CommonEngine({ allowedHosts })

/**
 * Example Express Rest API endpoints can be defined here.
 * Uncomment and define endpoints as necessary.
 *
 * Example:
 * ```ts
 * app.get('/api/**', (req, res) => {
 *   // Handle API request
 * });
 * ```
 */

/**
 * Health check for load balancers and uptime monitoring.
 * Has to stay above the catch-all handlers, so that it doesn't render the app.
 */
app.get("/health", (req, res) => {
	res.set("Cache-Control", "no-store")
	res.status(200).json({ status: "ok" })
})

/**
 * Serve static files from /browser
 */
app.get(
	"**",
	express.static(browserDistFolder, {
		maxAge: "1y",
		index: false,
		redirect: false
	})
)

/**
 * Handle all other requests by rendering the Angular application.
 */
app.get("**", (req, res, next) => {
	const { protocol, originalUrl, baseUrl, headers } = req

	// The rendered markup depends on the requested language, so caches in front
	// of this server have to keep the variants apart
	res.vary("Accept-Language")

	// The application writes into this while rendering if the route turns out
	// to resolve to nothing
	const responseState = { status: 200 }

	commonEngine
		.render({
			bootstrap: AppServerModule,
			documentFilePath: indexHtml,
			url: `${protocol}://${headers.host}${originalUrl}`,
			publicPath: browserDistFolder,
			providers: [
				{ provide: APP_BASE_HREF, useValue: baseUrl },
				{
					provide: REQUEST_LANGUAGE,
					useValue: headers["accept-language"] ?? null
				},
				{ provide: RESPONSE_STATE, useValue: responseState }
			]
		})
		.then(html => res.status(responseState.status).send(html))
		.catch(err => next(err))
})

/**
 * Start the server if this module is the main entry point.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4000.
 */
if (isMainModule(import.meta.url)) {
	const port = process.env["PORT"] || 3001

	app.listen(port, () => {
		console.log(`Node Express server listening on http://localhost:${port}`)
	})
}
