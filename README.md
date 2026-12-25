# KramKit Luma CSP

Free MIT-licensed companion for [KramKit Improved Layered Navigation](https://kramkit.com/). Tested on Magento Open Source 2.4.9 with the stock Magento Luma theme. Install it alongside the navigation module when enforcing a script policy that disallows dynamic code generation. Keep the navigation module enabled for its built-in full page cache integration.

## Installation

Version `1.0.0-rc.1` is the first numbered release candidate. Try it on a staging copy with the intended storefront script policy. See the [changelog](CHANGELOG.md) for coverage.

Install the exact package from the Magento root.

```sh
composer require kramkit/module-luma-csp:1.0.0-rc.1
```

For a manual installation, unpack the source into `app/code/KramKit/LumaCsp` so that the directory directly contains `registration.php`. Use one installation method. Run the following commands from the Magento root and adjust deployment languages for the store.

```sh
php bin/magento module:enable KramKit_LumaCsp
php bin/magento setup:upgrade
php bin/magento setup:di:compile
php bin/magento setup:static-content:deploy -f --area frontend --theme Magento/luma en_US
php bin/magento cache:clean config layout block_html full_page
```

Purge external page caches and redeploy any other themes used by the store as required by the deployment process. The package leaves CSP settings and headers under Magento's control.

## Scope and tests

Only enforced Luma category, search and KramKit brand directory pages with script evaluation disabled receive the activation marker. KramKit All Products and individual brand listings use the category action. On these pages a RequireJS map supplies static Knockout accessors, restricted UI interpolation and fixed loader, modal and price renderers. The modal renderer reads the templates from the installed Magento UI module. The price renderer validates the markup supplied by the installed widgets. Neither renderer evaluates template code. Magento files remain under their original licenses and are not bundled here. The map stays inactive on Hyvä, product detail, checkout, admin and report-only pages.

In Stores → Configuration → General → KramKit Luma CSP, enable **Highlight keyboard focus on supported listings** to add a high-contrast focus outline to these pages. The setting supports website and store view overrides. Refresh the full page cache after changing it.

Test third-party components, customer-specific content and custom templates before deployment. Unknown bindings or unsupported template formats can stop a widget. Add explicit handlers with tests for customizations. Check browser violations and exercise category and search filters, variant prices, minicart and removal confirmation before and after a cache hit.

Run the tests from this directory with Node and a Magento checkout that includes Magento_Weee.

```sh
KRAMKIT_MAGENTO_ROOT=/absolute/path/to/magento node --test Test/*.test.cjs
```

To roll back, restore a tested Luma policy, disable `KramKit_LumaCsp`, rebuild the static assets and clear caches. Stock Luma components can require dynamic compilation.
