# KramKit Luma CSP

## 1.0.0-rc.1

- First numbered release candidate for Magento Luma catalog pages under enforced script CSP, including static bindings and supported Magento loader, modal and price templates.
- Reads modal templates from the installed Magento UI module and validates the price markup supplied by installed widgets before rendering it.
- Verify the active policy, filter updates, variant price changes and minicart removal on cold and warm catalog pages in staging. Review custom templates and widgets before deployment.
