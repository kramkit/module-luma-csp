<?php

declare(strict_types=1);

namespace KramKit\LumaCsp\Observer;

use Magento\Csp\Api\ModeConfigManagerInterface;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Event\Observer;
use Magento\Framework\Event\ObserverInterface;
use Magento\Framework\View\DesignInterface;
use Magento\Framework\View\Page\Config;
use Magento\Store\Model\ScopeInterface;

class Listing implements ObserverInterface
{
    public function __construct(
        private readonly DesignInterface $design,
        private readonly ModeConfigManagerInterface $mode,
        private readonly ScopeConfigInterface $settings,
        private readonly Config $head
    ) {
    }

    public function execute(Observer $observer): void
    {
        $action = $observer->getEvent()->getFullActionName();
        if (
            in_array($action, ['catalog_category_view', 'catalogsearch_result_index', 'brands_brand_index'], true)
            && $this->design->getDesignTheme()->getFullPath() === 'frontend/Magento/luma'
            && !$this->mode->getConfigured()->isReportOnly()
            && !$this->allowsEval($action)
        ) {
            $this->head->setMetadata('kramkit-luma-csp', '1');
            if ($this->settings->isSetFlag('kramkit_luma_csp/catalog/visible_focus', ScopeInterface::SCOPE_STORE)) {
                $this->head->addBodyClass('kramkit-luma-visible-focus');
                $this->head->addPageAsset('KramKit_LumaCsp::css/visible-focus.css');
            }
        }
    }

    private function allowsEval(string $action): bool
    {
        $override = $this->settings->getValue(
            'csp/policies/storefront_' . $action . '/scripts/eval',
            ScopeInterface::SCOPE_STORE
        );
        return (bool) ($override ?? $this->settings->getValue(
            'csp/policies/storefront/scripts/eval',
            ScopeInterface::SCOPE_STORE
        ));
    }
}
