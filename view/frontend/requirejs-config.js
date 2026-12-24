var config = document.querySelector('meta[name="kramkit-luma-csp"][content="1"]') ? {
    map: {
        'Magento_Ui/js/modal/modal': {
            'mage/template': 'KramKit_LumaCsp/js/modal-template'
        },
        'Magento_Ui/js/block-loader': {
            'mage/template': 'KramKit_LumaCsp/js/loader-template'
        },
        'Magento_Catalog/js/price-box': {
            'mage/template': 'KramKit_LumaCsp/js/price-template'
        },
        'Magento_Weee/js/price-box-mixin': {
            'mage/template': 'KramKit_LumaCsp/js/price-template'
        },
        '*': {
            'ko': 'KramKit_LumaCsp/js/bindings',
            'knockout': 'KramKit_LumaCsp/js/bindings',
            'mage/utils/template': 'KramKit_LumaCsp/js/template'
        }
    }
} : {};
